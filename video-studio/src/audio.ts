import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { cueSchema, type Cue } from './schema.ts';
import { digest, ffmpeg, ffprobe, inputFile, json, run, saveJson } from './project.ts';

export async function probe(file: string) {
  const result = await run(
    ffprobe(),
    ['-v', 'error', '-show_streams', '-show_format', '-print_format', 'json', file],
    { collect: true },
  );
  return z
    .object({
      streams: z.array(
        z
          .object({
            codec_type: z.string(),
            width: z.number().optional(),
            height: z.number().optional(),
            codec_name: z.string().optional(),
            avg_frame_rate: z.string().optional(),
          })
          .passthrough(),
      ),
      format: z.object({ duration: z.coerce.number().finite() }).passthrough(),
    })
    .parse(JSON.parse(result));
}

/**
 * Smooth FFmpeg sidechain ducking for a music track under one or more voice windows.
 * Uses true sidechain compression (attack 25ms, release 460ms) instead of hard volume jumps.
 */
export async function duckMusicTrack(options: {
  musicFile: string;
  voiceFile?: string;
  outputFile: string;
  trimSec: number;
  durationSec: number;
  fadeSec: number;
  duckRatio?: number;
}) {
  const { musicFile, voiceFile, outputFile, trimSec, durationSec, fadeSec, duckRatio = 7 } = options;
  const fadeFilter =
    fadeSec > 0
      ? `afade=t=in:d=${fadeSec},afade=t=out:st=${Math.max(0, durationSec - fadeSec)}:d=${fadeSec}`
      : 'anull';

  if (voiceFile) {
    await run(ffmpeg(), [
      '-hide_banner',
      '-loglevel',
      'error',
      '-nostdin',
      '-y',
      '-ss',
      String(trimSec),
      '-t',
      String(durationSec),
      '-i',
      musicFile,
      '-t',
      String(durationSec),
      '-i',
      voiceFile,
      '-filter_complex',
      `[0:a]${fadeFilter},aresample=48000[m];[1:a]aresample=48000[v];[m][v]sidechaincompress=threshold=0.025:ratio=${duckRatio}:attack=25:release=460:makeup=1[out]`,
      '-map',
      '[out]',
      '-ar',
      '48000',
      '-ac',
      '2',
      outputFile,
    ]);
    return;
  }

  await run(ffmpeg(), [
    '-hide_banner',
    '-loglevel',
    'error',
    '-nostdin',
    '-y',
    '-ss',
    String(trimSec),
    '-t',
    String(durationSec),
    '-i',
    musicFile,
    '-vn',
    '-ar',
    '48000',
    '-ac',
    '2',
    '-af',
    fadeFilter,
    outputFile,
  ]);
}

/**
 * 2-pass EBU R128 loudness mastering (default -14 LUFS for social/YouTube, TP -1.5 dBTP).
 */
export async function masterVideoAudio(
  inputMp4: string,
  outputMp4: string,
  targetI = -14,
  targetTP = -1.5,
  targetLRA = 11,
) {
  const analysis = await run(
    ffmpeg(),
    [
      '-hide_banner',
      '-nostdin',
      '-i',
      inputMp4,
      '-af',
      `loudnorm=I=${targetI}:TP=${targetTP}:LRA=${targetLRA}:print_format=json`,
      '-f',
      'null',
      '-',
    ],
    { collect: true },
  );

  const jsonMatch = analysis.match(/\{[\s\S]*"input_i"[\s\S]*\}/);
  if (!jsonMatch) {
    await copyFile(inputMp4, outputMp4);
    return;
  }

  const m = JSON.parse(jsonMatch[0]) as Record<string, string>;
  // Skip mastering if the audio stream is completely silent (-inf)
  if (!Number.isFinite(Number(m.input_i))) {
    await copyFile(inputMp4, outputMp4);
    return;
  }

  const filter = `loudnorm=I=${targetI}:TP=${targetTP}:LRA=${targetLRA}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;

  await run(ffmpeg(), [
    '-hide_banner',
    '-loglevel',
    'error',
    '-nostdin',
    '-y',
    '-i',
    inputMp4,
    '-c:v',
    'copy',
    '-af',
    filter,
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-ar',
    '48000',
    '-movflags',
    '+faststart',
    outputMp4,
  ]);
}

export function subtitle(cues: Cue[], format: 'srt' | 'vtt') {
  const timestamp = (ms: number) => {
    const hhmmss = new Date(ms).toISOString().slice(11, 23);
    return format === 'srt' ? hhmmss.replace('.', ',') : hhmmss;
  };
  const body = cues
    .map(
      (cue, i) =>
        `${format === 'srt' ? `${i + 1}\n` : ''}${timestamp(cue.startMs)} --> ${timestamp(cue.endMs)}\n${cue.text.replaceAll('-->', '→')}`,
    )
    .join('\n\n');
  return `${format === 'vtt' ? 'WEBVTT\n\n' : ''}${body}\n`;
}

export async function saveCaptions(directory: string, cues: Cue[]) {
  await saveJson(join(directory, 'captions.json'), cues);
  await writeFile(join(directory, 'subtitles.srt'), subtitle(cues, 'srt'));
  await writeFile(join(directory, 'subtitles.vtt'), subtitle(cues, 'vtt'));
}

const segment = z.object({
  text: z.string(),
  offsets: z.object({ from: z.number().int(), to: z.number().int() }),
  tokens: z
    .array(
      z.object({
        text: z.string(),
        p: z.number().min(0).max(1).optional(),
        offsets: z.object({ from: z.number().int(), to: z.number().int() }).optional(),
      }),
    )
    .optional(),
});

export function parseWhisper(value: unknown) {
  const raw = z.object({ transcription: z.array(segment) }).parse(value);
  const captions = raw.transcription.flatMap((entry) => {
    const text = entry.text.trim();
    return text && entry.offsets.to > entry.offsets.from
      ? [cueSchema.parse({ text, startMs: entry.offsets.from, endMs: entry.offsets.to })]
      : [];
  });
  const tokens = raw.transcription.flatMap((entry) =>
    (entry.tokens ?? []).flatMap((token) => {
      if (
        !token.offsets ||
        token.offsets.from < 0 ||
        token.offsets.to <= token.offsets.from ||
        /^\s*\[_/.test(token.text) ||
        !token.text.trim()
      ) {
        return [];
      }
      return [
        {
          text: token.text,
          startMs: token.offsets.from,
          endMs: token.offsets.to,
          confidence: token.p ?? null,
        },
      ];
    }),
  );
  return { text: captions.map((cue) => cue.text).join(' '), captions, tokens };
}

export async function transcribe(
  root: string,
  input: string,
  language: 'ar' | 'en',
  reference?: string,
) {
  const executable = process.env.SZ_WHISPER ?? 'whisper-cli';
  const model = process.env.SZ_WHISPER_MODEL;
  if (!model) throw new Error('Set SZ_WHISPER_MODEL to a local multilingual whisper.cpp model.');
  if (language === 'ar' && /\.en(?:[.-]|$)/i.test(model)) {
    throw new Error('Arabic requires a multilingual model.');
  }
  const original = await inputFile(root, input);
  const modelHash = await digest(model);
  const fingerprint = `${await digest(original)}-${language}-${modelHash.slice(0, 16)}`;
  const dir = join(root, 'transcripts', fingerprint);
  const raw = join(dir, 'whisper.json');
  await mkdir(dir, { recursive: true });
  if (!existsSync(raw)) {
    const wav = join(dir, 'analysis.wav');
    await run(ffmpeg(), [
      '-nostdin',
      '-y',
      '-i',
      original,
      '-vn',
      '-ar',
      '16000',
      '-ac',
      '1',
      '-c:a',
      'pcm_s16le',
      wav,
    ]);
    const dtw = process.env.SZ_WHISPER_DTW;
    await run(executable, [
      '-m',
      model,
      '-f',
      wav,
      '-l',
      language,
      '-ojf',
      '-of',
      join(dir, 'whisper'),
      ...(dtw ? ['-dtw', dtw] : []),
    ]);
  }
  const transcript = parseWhisper(await json(raw));
  const silences = await run(
    ffmpeg(),
    ['-hide_banner', '-nostdin', '-i', original, '-vn', '-af', 'silencedetect=noise=-42dB:d=0.35', '-f', 'null', '-'],
    { collect: true },
  );
  const markers = [...silences.matchAll(/silence_(start|end): ([\d.]+)/g)].map((item) => ({
    kind: item[1],
    atMs: Math.round(Number(item[2]) * 1000),
  }));
  await saveJson(join(dir, 'audio-metadata.json'), {
    ...(await probe(original)),
    silenceMarkers: markers,
    modelHash,
  });
  await saveJson(join(dir, 'transcript.json'), transcript);
  const corrections = join(dir, 'captions.corrected.json');
  const cues = existsSync(corrections)
    ? z.array(cueSchema).parse(await json(corrections))
    : transcript.captions;
  await saveCaptions(dir, cues);
  if (reference) {
    const supplied = await readFile(await inputFile(root, reference), 'utf8');
    const normalize = (value: string) =>
      value.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{M}]/gu, '').replace(/\s+/g, ' ').trim();
    await saveJson(join(dir, 'reference-review.json'), {
      identicalAfterNormalization: normalize(supplied) === normalize(transcript.text),
      supplied: supplied.trim(),
      recognized: transcript.text,
    });
  }
  await copyFile(join(dir, 'subtitles.srt'), join(root, 'transcripts', 'latest.srt'));
  console.log(dir);
}

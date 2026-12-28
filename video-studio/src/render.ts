import { existsSync } from 'node:fs';
import { copyFile, cp, mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { basename, dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { cacheSfxFile, ensureStudioHdris, resolveCachedSfx, syncStudioSfx } from './cache.ts';
import { duckMusicTrack, masterVideoAudio, probe, saveCaptions } from './audio.ts';
import { checkStage, proofFolder, renderedVideoKey } from './editorial.ts';
import { interactionsInWindow } from './interaction.ts';
import { ffmpeg, ffprobe, inputFile, json, loadProject, projectMotion, repoRoot, run, saveJson, studioRoot } from './project.ts';
import { eventsSchema, openingSampleMs, sampleProofRanges, type Interaction, type ProofRange } from './schema.ts';
import { mixSfxVolume, placeSfx, sfxLicense, sfxSource, type SfxCue, type SfxName } from './sfx.ts';
import type {
  AudioTrackInput,
  ResolvedMediaInfo,
  StoryboardCompositionProps,
} from './motion/compositions/StoryboardComposition.tsx';

const remotionEntry = fileURLToPath(new URL('./motion/index.ts', import.meta.url));
const remotionCli = join(studioRoot, 'node_modules', '@remotion', 'cli', 'remotion-cli.js');
const seconds = (ms: number) => String(ms / 1000);

export function effectiveFps(
  briefFps: 30 | 60,
  mode: 'sample' | 'proof' | 'draft' | 'look' | 'final',
): 30 | 60 {
  return mode === 'final' || mode === 'look' ? briefFps : 30;
}

export function renderConcurrency(
  quality: 'draft' | 'final',
  raw = process.env.SZ_CONCURRENCY,
  cpuCount = availableParallelism(),
): number {
  const cap = Math.max(1, Math.min(Math.floor(cpuCount) || 1, 12));
  const fallback = Math.min(quality === 'final' ? 4 : 2, cap);
  const trimmed = raw?.trim();
  if (!trimmed || !/^\d+$/.test(trimmed)) return fallback;
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, cap);
}

export function safeAreaFilter(safe: readonly [number, number, number, number]): string {
  const [top, right, bottom, left] = safe;
  const pct = (value: number) => (value / 100).toFixed(4);
  const middleH = Math.max(0, 100 - top - bottom);
  const innerW = Math.max(0, 100 - left - right);
  const boxes: string[] = [];
  if (top > 0) boxes.push(`drawbox=x=0:y=0:w=iw:h=ih*${pct(top)}:color=red@0.22:t=fill`);
  if (bottom > 0) boxes.push(`drawbox=x=0:y=ih*${pct(100 - bottom)}:w=iw:h=ih*${pct(bottom)}:color=red@0.22:t=fill`);
  if (left > 0 && middleH > 0) {
    boxes.push(`drawbox=x=0:y=ih*${pct(top)}:w=iw*${pct(left)}:h=ih*${pct(middleH)}:color=red@0.22:t=fill`);
  }
  if (right > 0 && middleH > 0) {
    boxes.push(`drawbox=x=iw*${pct(100 - right)}:y=ih*${pct(top)}:w=iw*${pct(right)}:h=ih*${pct(middleH)}:color=red@0.22:t=fill`);
  }
  if (innerW > 0 && middleH > 0) {
    boxes.push(`drawbox=x=iw*${pct(left)}:y=ih*${pct(top)}:w=iw*${pct(innerW)}:h=ih*${pct(middleH)}:color=yellow@0.85:t=2`);
  }
  return boxes.join(',');
}

const brandFiles: Record<string, string> = {
  'logo-light.svg': 'public/assets/logo-lightmode-v2.svg',
  'logo-dark.svg': 'public/assets/logo-darkmode-v2.svg',
  'beiruti.woff2': 'public/fonts/beiruti/Beiruti-VariableFont_wght.woff2',
  'beiruti-ext.woff2': 'public/fonts/beiruti/beiruti-ext.woff2',
  'plex.woff2': 'public/fonts/ibm-plex-sans-arabic/ibm-plex-sans-arabic-regular.woff2',
  'plex-ext.woff2': 'public/fonts/ibm-plex-sans-arabic/ibm-plex-sans-arabic-regular-ext.woff2',
  'plex-bold.woff2': 'public/fonts/ibm-plex-sans-arabic/ibm-plex-sans-arabic-bold.woff2',
  'plex-bold-ext.woff2': 'public/fonts/ibm-plex-sans-arabic/ibm-plex-sans-arabic-bold-ext.woff2',
};

export async function syncBrandAssets(publicDir: string) {
  const brandDir = join(publicDir, 'brand');
  await mkdir(brandDir, { recursive: true });
  await Promise.all(
    Object.entries(brandFiles).map(([file, source]) =>
      copyFile(join(repoRoot, source), join(brandDir, file)),
    ),
  );
}

function browserExecutablePath(): string | undefined {
  const env = process.env.SZ_CHROME?.replace(/^"|"$/g, '');
  return env && existsSync(env) ? env : undefined;
}

async function prepareProjectEntry(root: string, output: string, publicDir: string) {
  const local = await projectMotion(root);
  if (!local) return remotionEntry;
  const entryPoint = join(output, 'entry.ts');
  const importPath = (file: string) => JSON.stringify(file.replaceAll('\\', '/'));
  const studioModule = importPath(join(studioRoot, 'src', 'motion', 'Root.tsx'));
  await writeFile(entryPoint, [
    'import { registerRoot } from "remotion";',
    `import { withProjectScenes } from ${studioModule};`,
    `import projectScenes from ${importPath(local.entry)};`,
    'registerRoot(withProjectScenes(projectScenes));',
    '',
  ].join('\n'));
  await Promise.all(['models', 'draco'].map(async (directory) => {
    const source = join(studioRoot, 'public', directory);
    if (existsSync(source)) await cp(source, join(publicDir, directory), { recursive: true });
  }));
  await ensureStudioHdris(publicDir);
  return entryPoint;
}

export async function compose(
  root: string,
  placement: string | undefined,
  mode: 'sample' | 'proof' | 'draft' | 'look' | 'final',
) {
  const project = await loadProject(root, placement, mode === 'final');
  const { brief, storyboard, destination, used, dimensions, safe } = project;
  const key = mode === 'look' ? undefined : await checkStage(root, project, mode === 'proof' ? 'sample' : mode);

  if (mode === 'sample') {
    const limit = openingSampleMs;
    const clipEnd = <T extends { startMs: number; endMs: number }>(items: T[]) =>
      items.filter((t) => t.startMs < limit).map((t) => ({ ...t, endMs: Math.min(limit, t.endMs) }));
    storyboard.scenes = clipEnd(storyboard.scenes);
    storyboard.captions = clipEnd(storyboard.captions);
    storyboard.audio = clipEnd(storyboard.audio);
    const ids = new Set([
      ...storyboard.audio.map((t) => t.asset),
      ...storyboard.scenes.flatMap((s) => [s.asset, s.plate, ...(s.artwork ?? []).map(layer => layer.image?.asset)]),
    ]);
    for (const id of used.keys()) if (!ids.has(id)) used.delete(id);
  }

  const multiplier = mode === 'draft' || mode === 'sample' || mode === 'proof' ? 0.5 : 1;
  const fps = effectiveFps(brief.fps, mode);
  const [width, height] = dimensions.map((value) => Math.round((value * multiplier) / 2) * 2);
  const output = join(root, '.work', `${destination.id}-${mode}`);
  const publicDir = join(output, 'public');
  const mediaDir = join(publicDir, 'media');
  await mkdir(mediaDir, { recursive: true });
  const entryPoint = await prepareProjectEntry(root, output, publicDir);

  const sharedPublic = join(studioRoot, 'public');
  await Promise.all([
    syncBrandAssets(publicDir),
    syncBrandAssets(sharedPublic),
    ensureStudioHdris(sharedPublic),
    syncStudioSfx(publicDir),
    syncStudioSfx(sharedPublic),
  ]);

  const media: Record<string, ResolvedMediaInfo> = {};
  const geometry = new Map<string, { width?: number; height?: number; duration: number }>();

  for (const [id, asset] of used) {
    const extension = extname(asset.file).toLowerCase();
    const supported: Record<string, string[]> = {
      image: ['.png', '.jpg', '.jpeg', '.webp'],
      video: ['.webm', '.mp4', '.mov'],
      audio: ['.wav', '.mp3', '.m4a', '.flac', '.ogg'],
      lottie: ['.json'],
    };
    if (!supported[asset.kind]?.includes(extension)) {
      throw new Error(`Unsupported ${asset.kind} format for ${id}.`);
    }
    const relName = `${id}${extension}`;
    const original = await inputFile(root, asset.file);
    await copyFile(original, join(mediaDir, relName));

    let aspectRatio: number | undefined;
    if (asset.kind === 'video') {
      const meta = await probe(original);
      const stream = meta.streams.find((item) => item.codec_type === 'video');
      if (!stream) throw new Error(`Asset ${id} has no video stream.`);
      geometry.set(id, { width: stream.width, height: stream.height, duration: meta.format.duration * 1000 });
      if (stream.width && stream.height) aspectRatio = stream.width / stream.height;
    } else if (asset.kind === 'image') {
      const resolution = await run(
        ffprobe(),
        ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', original],
        { collect: true },
      );
      const [imgW, imgH] = resolution.trim().split(',').map(Number);
      if (!imgW || !imgH) throw new Error(`Asset ${id} has no readable image dimensions.`);
      geometry.set(id, { width: imgW, height: imgH, duration: Infinity });
      aspectRatio = imgW / imgH;
    }

    let events: Interaction[] | undefined;
    if (asset.events) {
      const timing = eventsSchema.parse(await json(await inputFile(root, asset.events)));
      events = timing.events;
      const size = geometry.get(id);
      if (size && Math.abs((size.width ?? 0) / (size.height ?? 1) - timing.width / timing.height) > 0.03) {
        throw new Error(`Asset ${id} does not match interaction recording dimensions.`);
      }
    }

    media[id] = {
      src: `media/${relName}`,
      kind: asset.kind,
      aspectRatio,
      attribution: asset.attribution,
      events,
    };
  }

  const length = storyboard.scenes.at(-1)!.endMs;
  const audioTracks: AudioTrackInput[] = [];
  const foregroundAudio = storyboard.audio
    .filter(({ role, gain }) => gain > 0 && (role === 'voice' || role === 'music'))
    .map(({ startMs, endMs }) => ({ startMs, endMs }));
  let cueCounter = 0;

  // Prepare voice reference file for smooth FFmpeg sidechain ducking when music overlaps voice
  const firstVoice = storyboard.audio.find((t) => t.role === 'voice');
  const voiceFileAbs = firstVoice ? join(publicDir, media[firstVoice.asset].src) : undefined;

  for (const [i, track] of storyboard.audio.entries()) {
    const info = media[track.asset];
    const originalAbs = join(publicDir, info.src);
    const sourceLenMs = (await probe(originalAbs)).format.duration * 1000;
    if (track.trimMs + track.endMs - track.startMs > sourceLenMs + 50) {
      throw new Error(`Audio track ${track.asset} exceeds its source.`);
    }
    const durationMs = track.endMs - track.startMs;
    const fadeSec = Math.min(track.fadeMs, durationMs / 2) / 1000;
    const overlapsVoice =
      track.role === 'music' &&
      storyboard.audio.some(
        (other) => other.role === 'voice' && other.endMs > track.startMs && other.startMs < track.endMs,
      );

    let trackRelSrc = info.src;
    let effectiveTrimMs = track.trimMs;

    if (fadeSec > 0 || overlapsVoice) {
      const preparedRel = `media/track-${i}.wav`;
      await duckMusicTrack({
        musicFile: originalAbs,
        voiceFile: overlapsVoice ? voiceFileAbs : undefined,
        outputFile: join(publicDir, preparedRel),
        trimSec: track.trimMs / 1000,
        durationSec: durationMs / 1000,
        fadeSec,
      });
      trackRelSrc = preparedRel;
      effectiveTrimMs = 0;
    }

    audioTracks.push({
      id: `track-${i}-${track.role}`,
      src: trackRelSrc,
      startMs: track.startMs,
      endMs: track.endMs,
      trimMs: effectiveTrimMs,
      volume: track.role === 'sfx' ? mixSfxVolume(track.gain, track, foregroundAudio) : track.gain,
    });
  }

  const pickSfx = await resolveCachedSfx(storyboard.scenes.flatMap((scene) => [
    ...(scene.sfx ? [scene.sfx] : []),
    ...scene.accents.filter((accent) => scene.startMs + accent.atMs < length).map((accent) => accent.sound),
  ]));
  const pendingSfx: { sound: SfxCue; name: SfxName; at: number; cutoff: number; volume: number }[] = [];
  const addSfx = (name: SfxName, at: number, cutoff: number, volume: number) => {
    if (at >= cutoff) return;
    const sound = pickSfx(name);
    pendingSfx.push({ sound, name, at, cutoff, volume });
  };

  for (const scene of storyboard.scenes) {
    const size = scene.asset ? geometry.get(scene.asset) : undefined;
    const plate = scene.plate ? geometry.get(scene.plate) : undefined;
    if (plate && plate.duration < scene.endMs - scene.startMs - 45)
      throw new Error(`Plate ${scene.plate} ends before scene ${scene.id}. Shorten the shot or extend its source.`);
    const mediaDuration = size ? Math.min(scene.endMs - scene.startMs, size.duration - scene.mediaInMs) : 0;
    if (size && mediaDuration < scene.endMs - scene.startMs - 45) {
      throw new Error(`Video ${scene.asset} is too short for scene ${scene.id}. Trim the storyboard or use a still.`);
    }

    const events = interactionsInWindow(
      scene.asset ? media[scene.asset]?.events ?? [] : [], scene.mediaInMs, scene.endMs - scene.startMs,
    );

    for (const accent of scene.accents) {
      addSfx(accent.sound, scene.startMs + accent.atMs, length, accent.gain);
    }

    if (scene.sfx) {
      addSfx(scene.sfx, scene.startMs, scene.endMs, 0.48);
    }

    for (const event of events) {
      if (event.type === 'move') continue;
      addSfx(event.type === 'key' ? 'key' : 'click', scene.startMs + event.atMs, scene.endMs, 0.36);
    }
  }

  // Cache every resolved SFX cue into `.cache/sfx/` and stage into `public/sfx/` for offline rendering
  const stagedSfx = new Map<string, string>();
  for (const item of pendingSfx) {
    let relPath = stagedSfx.get(item.sound.file);
    if (!relPath) {
      const cached = await cacheSfxFile(item.sound);
      relPath = `sfx/${item.sound.file}`;
      const destinationFile = join(publicDir, relPath);
      await mkdir(dirname(destinationFile), { recursive: true });
      await copyFile(cached, destinationFile);
      stagedSfx.set(item.sound.file, relPath);
    }
    const timing = placeSfx(item.sound, item.at, item.cutoff);
    if (timing.endMs > timing.startMs) {
      audioTracks.push({
        id: `sfx-${++cueCounter}-${item.name}`,
        src: relPath,
        remote: false,
        sourceUrl: item.sound.src,
        ...timing,
        volume: mixSfxVolume(item.volume, timing, foregroundAudio),
      });
    }
  }

  const inputProps: StoryboardCompositionProps = {
    title: brief.title,
    story: brief.story,
    language: brief.language,
    theme: brief.theme,
    fps,
    width,
    height,
    durationMs: length,
    safeArea: safe,
    motionBlur: brief.motionBlur,
    scenes: storyboard.scenes,
    captions: storyboard.captions,
    media,
    audioTracks,
    foregroundAudio,
    localSfx: true,
  };

  await saveJson(join(output, 'props.json'), inputProps);
  await saveCaptions(output, storyboard.captions);

  return {
    ...project,
    fps,
    key,
    output,
    entryPoint,
    publicDir,
    inputProps,
    width,
    height,
    length,
    hasAudio: audioTracks.length > 0 || storyboard.scenes.some((scene) =>
      scene.kind === 'composition' &&
      (scene.component === 'MadarIntro' || scene.component === 'MadarOutro') &&
      scene.props?.withSfx !== false,
    ),
  };
}

export async function renderComposition(options: {
  compositionId: string;
  entryPoint?: string;
  inputProps: Record<string, unknown>;
  publicDir: string;
  outputLocation: string;
  quality: 'draft' | 'final';
  muted?: boolean;
  transparent?: boolean;
  frameRange?: [number, number];
}) {
  const {
    compositionId,
    entryPoint = remotionEntry,
    inputProps,
    publicDir,
    outputLocation,
    quality,
    muted = false,
    transparent = false,
  } = options;
  await mkdir(dirname(outputLocation), { recursive: true });
  const browserExecutable = browserExecutablePath();

  const serveUrl = await bundle({
    entryPoint,
    publicDir,
  });

  const composition = await selectComposition({
    serveUrl,
    id: compositionId,
    inputProps,
    browserExecutable,
  });

  const ext = extname(outputLocation).toLowerCase();
  const isProResAlpha = transparent && ext === '.mov';
  const isWebmAlpha = transparent && ext === '.webm';

  await renderMedia({
    composition,
    serveUrl,
    inputProps,
    codec: isProResAlpha ? 'prores' : isWebmAlpha ? 'vp9' : 'h264',
    ...(isProResAlpha ? { proresProfile: '4444' as const } : {}),
    pixelFormat: isProResAlpha ? 'yuva444p10le' : isWebmAlpha ? 'yuva420p' : 'yuv420p',
    imageFormat: transparent || quality === 'final' ? 'png' : 'jpeg',
    jpegQuality: quality === 'final' ? 98 : 84,
    ...(isProResAlpha ? {} : { crf: quality === 'final' ? 16 : 24 }),
    concurrency: renderConcurrency(quality),
    browserExecutable,
    frameRange: options.frameRange,
    chromiumOptions: {
      gl: 'angle',
    },
    outputLocation,
    overwrite: true,
    muted,
    enforceAudioTrack: !muted,
    logLevel: process.env.SZ_VERBOSE ? 'info' : 'error',
  });
}

export async function signature(root: string, transparent = false) {
  const { briefSchema } = await import('./schema.ts');
  const brief = briefSchema.parse(await json(join(root, 'brief.json')));
  const publicDir = join(studioRoot, 'public');
  await Promise.all([syncBrandAssets(publicDir), ensureStudioHdris(publicDir), syncStudioSfx(publicDir)]);

  const folder = join(root, 'originals', 'signature');
  await mkdir(folder, { recursive: true });
  const ext = transparent ? '.webm' : '.mp4';
  const outputLocation = join(folder, `signature${ext}`);
  const isDark = !['nili', 'paper'].includes(brief.theme);

  await renderComposition({
    compositionId: transparent ? 'MadarIntroTransparent' : isDark ? 'MadarIntroDark' : 'MadarIntro',
    inputProps: {
      appearance: isDark ? 'dark' : 'light',
      mode: 'intro',
      transparent,
      withSfx: true,
    },
    publicDir,
    outputLocation,
    quality: 'final',
    muted: false,
    transparent,
  });

  if (!transparent) await verify(outputLocation, 1920, 1080, 3500, 60, true);
  return outputLocation;
}

export async function renderShowcase(
  compositionId: string,
  outputFile: string,
  props: Record<string, unknown> = {},
) {
  const publicDir = join(studioRoot, 'public');
  await Promise.all([syncBrandAssets(publicDir), ensureStudioHdris(publicDir), syncStudioSfx(publicDir)]);
  const transparent = compositionId.includes('Transparent') || /\.(webm|mov)$/i.test(outputFile);
  const withSound = compositionId.startsWith('Madar');
  await renderComposition({
    compositionId,
    inputProps: { ...(transparent ? { transparent: true } : {}), ...props },
    publicDir,
    outputLocation: outputFile,
    quality: 'final',
    muted: !withSound,
    transparent,
  });
  return outputFile;
}

export async function openStudioPreview(root?: string, placement?: string) {
  const publicDir = join(studioRoot, 'public');
  await Promise.all([syncBrandAssets(publicDir), ensureStudioHdris(publicDir), syncStudioSfx(publicDir)]);

  const args = [remotionCli, 'studio', remotionEntry];
  if (root) {
    const cut = await compose(root, placement, 'look');
    args[2] = cut.entryPoint;
    args.push('--props', join(cut.output, 'props.json'), '--public-dir', cut.publicDir);
  }
  await run(process.execPath, args, { cwd: studioRoot });
}

async function renderProof(cut: Awaited<ReturnType<typeof compose>>, proof: ProofRange, output: string) {
  const { fps } = cut;
  const start = Math.floor(proof.startMs * fps / 1000);
  const end = Math.min(Math.ceil(proof.endMs * fps / 1000), Math.round(cut.length * fps / 1000));
  const startMs = start * 1000 / fps;
  const endMs = end * 1000 / fps;
  const candidate = join(output, `video-${process.pid}.pending.mp4`);
  const file = join(output, 'video.mp4');
  await renderComposition({
    compositionId: 'StoryboardComposition',
    entryPoint: cut.entryPoint,
    inputProps: cut.inputProps,
    publicDir: cut.publicDir,
    outputLocation: candidate,
    quality: 'draft',
    muted: !cut.hasAudio,
    frameRange: [start, end - 1],
  });
  await verify(candidate, cut.width, cut.height, endMs - startMs, fps, cut.hasAudio);
  await rename(candidate, file);
  await saveJson(join(output, 'range.json'), { startMs, endMs, reason: proof.reason });
  await review(file, cut.storyboard.scenes
    .filter((scene) => scene.startMs < endMs && scene.endMs > startMs)
    .map((scene) => ({ id: scene.id, startMs: Math.max(scene.startMs, startMs) - startMs, endMs: Math.min(scene.endMs, endMs) - startMs })), output, cut.safe);
  return file;
}

export async function render(
  root: string,
  placement: string | undefined,
  mode: 'sample' | 'draft' | 'final',
) {
  const cut = await compose(root, placement, mode);
  const directory = join(root, 'exports', cut.destination.id, mode);
  await mkdir(directory, { recursive: true });
  const file = join(directory, 'video.mp4');
  const rawCandidate = join(directory, `video-${process.pid}.raw.mp4`);
  const candidate = join(directory, `video-${process.pid}.pending.mp4`);

  if (mode === 'draft' && cut.length <= openingSampleMs) {
    await copyFile(join(directory, '../sample/video.mp4'), candidate);
  } else {
    await renderComposition({
      compositionId: 'StoryboardComposition',
      entryPoint: cut.entryPoint,
      inputProps: cut.inputProps as unknown as Record<string, unknown>,
      publicDir: cut.publicDir,
      outputLocation: rawCandidate,
      quality: mode === 'final' ? 'final' : 'draft',
      muted: !cut.hasAudio,
    });

    // Apply 2-pass EBU R128 loudness mastering on final deliveries with audio
    if (mode === 'final' && cut.hasAudio) {
      await masterVideoAudio(rawCandidate, candidate, cut.brief.loudnessTarget ?? -14, -1.5, 11);
      await rm(rawCandidate, { force: true });
    } else {
      await rename(rawCandidate, candidate);
    }
  }

  await verify(candidate, cut.width, cut.height, cut.length, cut.fps, cut.hasAudio);
  const proofs = mode === 'sample' ? sampleProofRanges(cut.storyboard.sampleProof) : [];
  const proofFiles = [];
  if (proofs.length) {
    const proofCut = await compose(root, cut.destination.id, 'proof');
    for (const [index, proof] of proofs.entries()) {
      proofFiles.push(await renderProof(proofCut, proof, join(directory, proofFolder(index))));
    }
  }
  await rename(candidate, file);
  await saveJson(file + '.json', { key: cut.key, video: await renderedVideoKey(file, proofs.length) });
  await Promise.all(
    ['subtitles.srt', 'subtitles.vtt'].map((item) => copyFile(join(cut.output, item), join(directory, item))),
  );
  await saveJson(
    join(directory, 'credits.json'),
    [
      ...[...cut.used].map(([id, asset]) => ({
        id,
        source: asset.source,
        license: asset.license,
        attribution: asset.attribution,
      })),
      ...[...new Set(cut.inputProps.audioTracks
        .map((track) => track.sourceUrl ?? (track.remote ? track.src : undefined))
        .filter((url): url is string => Boolean(url)))]
        .map((url) => ({ id: url.split('/').at(-1)!.slice(0, -4), source: sfxSource, license: sfxLicense, url })),
    ],
  );
  await review(file, cut.storyboard.scenes, directory, cut.safe);
  console.log(file);
  for (const proof of proofFiles) console.log(proof);
  return file;
}

export async function verify(
  file: string,
  width?: number,
  height?: number,
  durationMs?: number,
  fps?: number,
  needsAudio = false,
) {
  const meta = await probe(file);
  const image = meta.streams.find(({ codec_type }) => codec_type === 'video');
  if (!image?.width || !image.height || image.codec_name !== 'h264') {
    throw new Error('Expected a decodable H.264 video stream.');
  }
  if ((width && width !== image.width) || (height && height !== image.height)) {
    throw new Error('Output dimensions do not match the cut.');
  }
  if (durationMs && Math.abs(meta.format.duration * 1000 - durationMs) > 200) {
    throw new Error('Output duration does not match the storyboard.');
  }
  const [frames, units] = (image.avg_frame_rate ?? '').split('/').map(Number);
  if (fps && (!Number.isFinite(frames / units) || Math.abs(frames / units - fps) > 0.05)) {
    throw new Error('Output frame rate does not match the brief.');
  }
  const audio = meta.streams.some(({ codec_type }) => codec_type === 'audio');
  if (needsAudio && !audio) {
    throw new Error('The expected audio stream is absent.');
  }
  const diagnostics = await run(
    ffmpeg(),
    [
      '-nostdin',
      '-hide_banner',
      '-xerror',
      '-i',
      file,
      '-vf',
      'blackdetect=d=0.18:pix_th=0.08,freezedetect=n=-60dB:d=0.55',
      ...(audio ? ['-af', 'ebur128=peak=true'] : []),
      '-f',
      'null',
      '-',
    ],
    { collect: true },
  );
  const summary = diagnostics.split('Summary:').at(-1);
  const audioLoudness = audio && summary?.match(/\bI:\s*(-?[\d.]+) LUFS/)?.[1];
  const audioPeak = audio && summary?.match(/\bPeak:\s*(-?[\d.]+) dBFS/)?.[1];
  const warnings = [...diagnostics.matchAll(/black_start:[^\r\n]+/g)].map(([line]) => line);
  const stillRanges: { startMs: number; endMs: number }[] = [];
  let stillStart: number | undefined;
  for (const [, kind, seconds] of diagnostics.matchAll(/freeze_(start|end):\s*([\d.]+)/g)) {
    const atMs = Math.round(Number(seconds) * 1000);
    if (kind === 'start') stillStart = atMs;
    else if (stillStart !== undefined) {
      stillRanges.push({ startMs: stillStart, endMs: atMs });
      stillStart = undefined;
    }
  }
  if (stillStart !== undefined) stillRanges.push({ startMs: stillStart, endMs: Math.round(meta.format.duration * 1000) });
  if (audioPeak && Number(audioPeak) >= 0) {
    throw new Error('The final mix reaches full scale. Lower the audio gains.');
  }
  await saveJson(join(dirname(file), 'verification.json'), {
    ...meta,
    audioLoudness,
    audioTruePeak: audioPeak,
    warnings,
    stillRanges,
  });
  return meta;
}

export async function still(file: string, atMs: number, output: string, vf?: string) {
  if (!Number.isInteger(atMs) || atMs < 0) {
    throw new Error('Still time must be a non-negative integer in milliseconds.');
  }
  await mkdir(dirname(output), { recursive: true });
  await run(ffmpeg(), [
    '-nostdin', '-y', '-v', 'error', '-ss', seconds(atMs), '-i', file,
    ...(vf ? ['-vf', vf] : []),
    '-frames:v', '1', output,
  ]);
}

export async function review(
  video: string,
  scenes: { id: string; startMs: number; endMs: number }[],
  directory: string,
  safeArea?: readonly [number, number, number, number],
) {
  const reviewDir = join(directory, 'review');
  await mkdir(reviewDir, { recursive: true });
  const overlayFilter = safeArea ? safeAreaFilter(safeArea) : undefined;
  const frames: { scene: string; atMs: number; file: string }[] = [];
  for (const [i, scene] of scenes.entries()) {
    const length = scene.endMs - scene.startMs;
    const margin = Math.min(90, length / 5);
    for (const [j, moment] of [scene.startMs + margin, scene.startMs + length / 2, scene.endMs - margin].entries()) {
      const atMs = Math.floor(moment);
      const file = `frame-${String(i * 3 + j + 1).padStart(3, '0')}.png`;
      await still(video, atMs, join(reviewDir, file), overlayFilter);
      frames.push({ scene: scene.id, atMs, file });
    }
  }
  const columns = Math.min(3, frames.length);
  for (let i = 0; i < frames.length; i += 18) {
    const rows = Math.ceil(Math.min(18, frames.length - i) / columns);
    await run(ffmpeg(), [
      '-nostdin',
      '-y',
      '-v',
      'error',
      '-start_number',
      String(i + 1),
      '-i',
      join(reviewDir, 'frame-%03d.png'),
      '-vf',
      `scale=360:360:force_original_aspect_ratio=decrease,pad=360:360:(ow-iw)/2:(oh-ih)/2,tile=${columns}x${rows}`,
      '-frames:v',
      '1',
      join(reviewDir, `contact-${i / 18 + 1}.png`),
    ]);
  }
  await saveJson(join(reviewDir, 'frames.json'), { video: basename(video), safeArea, frames });
}

export async function checkTools() {
  for (const [tool, args] of [
    [ffmpeg(), ['-version']],
    [ffprobe(), ['-version']],
    [process.execPath, [remotionCli, 'versions']],
  ] as const) {
    const output = await run(tool, [...args], { collect: true });
    console.log(output.split(/\r?\n/)[0]);
  }
  const chrome = browserExecutablePath();
  console.log(`Chrome: ${chrome ?? 'Remotion managed Chromium'}`);
}

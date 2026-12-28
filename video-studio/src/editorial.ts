import { existsSync } from 'node:fs';
import { intake } from './intake.ts';
import { analyzeRhythm } from './rhythm.ts';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import { probe } from './audio.ts';
import { digest, ffmpeg, inputFile, json, loadProject, projectMotion, run, saveJson, studioRoot } from './project.ts';
import { briefSchema, sampleProofRanges } from './schema.ts';

type Cut = Awaited<ReturnType<typeof loadProject>>;
export const stages = z.enum(['concept', 'voice', 'music', 'sample', 'draft']);
type Stage = z.infer<typeof stages>;
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function musicTracks({ storyboard }: Cut) {
  return storyboard.audio.filter(({ role, gain }) => role === 'music' && gain > 0);
}

function marketingCopyFlags(scene: Cut['storyboard']['scenes'][number]) {
  const length = scene.endMs - scene.startMs;
  const fallbackText = [...(scene.lines ?? [scene.title]), scene.note ?? ''].join(' ').trim();
  const cues = scene.onScreenCopy ?? (scene.kind === 'composition' || scene.kind === 'illustration' ? [] : [
    { text: fallbackText, startMs: 0, endMs: length },
  ]);
  const words = (text: string) => [...text.matchAll(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu)].length;
  const overloaded = cues.some((cue) => {
    const concurrent = cues.filter(({ startMs, endMs }) => startMs <= cue.startMs && endMs > cue.startMs);
    const count = concurrent.reduce((total, line) => total + words(line.text), 0);
    return cue.endMs - cue.startMs < 300 + count * 230;
  });
  return overloaded ? [scene.id + ': too much on-screen copy for its readable hold. Shorten the copy or extend the hold.'] : [];
}

export function critique(cut: Cut) {
  const { brief, storyboard, used } = cut;
  const { scenes, audio, captions } = storyboard;
  const flags: string[] = [];
  const voice = audio.filter((t) => t.role === 'voice');
  if (Boolean(voice.length) !== (brief.voice !== 'none')) {
    flags.push('Resolve the voice decision in the brief and timeline.');
  }
  if (voice.length && (!captions.length || voice.some((t) => !t.gain))) {
    flags.push('Check voice level and timed captions.');
  }
  const music = musicTracks(cut);
  const { music: choice, musicCoverage } = brief.diagnosis;
  if ((choice === 'provided' || choice === 'select') && !music.length) {
    flags.push('The brief calls for music. Add the selected, audible track before the sample or update the brief with the agreed change.');
  }
  if (choice === 'none' && music.length) {
    flags.push('The brief specifies no music. Resolve the music track in the storyboard.');
  }
  if (musicCoverage === 'full') {
    let coveredUntil = 0;
    for (const track of music.slice().sort((a, b) => a.startMs - b.startMs)) {
      if (track.startMs > coveredUntil) break;
      coveredUntil = Math.max(coveredUntil, track.endMs);
    }
    if (coveredUntil < scenes.at(-1)!.endMs) {
      flags.push('The brief calls for music throughout. Cover the full timeline with audible music tracks.');
    }
  }
  if (!['marketing', 'showcase'].includes(brief.story)) return flags;
  if (scenes.length > 1 && (scenes.at(-1)!.kind === 'logo-reveal' || scenes.at(-1)!.component === 'MadarIntro')) {
    flags.push('Close the film with the official outro scene. The logo reveal is the intro.');
  }
  if (
    scenes[0].kind === 'logo-reveal' ||
    (scenes[0].kind === 'hook' &&
      !scenes[0].treatment &&
      !scenes[0].lines &&
      !scenes[0].asset &&
      !scenes[0].plate &&
      !scenes[0].revealVariant)
  ) {
    flags.push('Open on a designed reveal, action or proof instead of a title card.');
  }
  for (const scene of scenes) {
    if (brief.story === 'marketing') flags.push(...marketingCopyFlags(scene));
    const still = !scene.asset || used.get(scene.asset)?.kind === 'image';
    if (
      still &&
      !['device3d', 'composition', 'lottie'].includes(scene.kind) &&
      !scene.artwork?.some((v) => v.frames.length > 1) &&
      !scene.plate &&
      !scene.data &&
      !scene.treatment &&
      !scene.lines &&
      !scene.revealVariant &&
      (scene.focus?.zoom ?? 1) < 1.15 &&
      scene.endMs - scene.startMs > 2500
    ) {
      flags.push(scene.id + ': long static hold. Recut or direct a meaningful reveal.');
    }
  }
  if (
    !brief.silenceReason &&
    !scenes.some((s) => s.sfx || s.accents.length) &&
    !audio.some((t) => t.gain > 0)
  ) {
    flags.push('Add sound that serves the cut or document intentional silence in silenceReason.');
  }
  return flags;
}

async function musicSelections(root: string, cut: Cut) {
  const tracks = musicTracks(cut);
  if (!tracks.length) throw new Error('Add an audible music track to the storyboard to audition it.');
  return Promise.all(tracks.map(async ({ asset, startMs, endMs, trimMs }) => {
    const file = await inputFile(root, cut.used.get(asset)!.file);
    const [metadata, source] = await Promise.all([probe(file), digest(file)]);
    const durationMs = endMs - startMs;
    if (!metadata.streams.some(({ codec_type }) => codec_type === 'audio')) {
      throw new Error(`Music asset ${asset} contains no audio stream.`);
    }
    if (trimMs + durationMs > metadata.format.duration * 1000 + 50) {
      throw new Error(`Music asset ${asset} is too short for the selected section.`);
    }
    return { asset, file, source, trimMs, durationMs, startMs, endMs };
  }));
}

export async function auditionMusic(root: string, cut: Cut) {
  const selections = await musicSelections(root, cut);
  const directory = join(root, '.work', 'music-auditions', cut.destination.id);
  await mkdir(directory, { recursive: true });
  const tracks = await Promise.all(selections.map(async (selection) => {
    const { asset, file, source, trimMs, durationMs, startMs, endMs } = selection;
    const output = join(directory, `${asset}-${source.slice(0, 12)}-${trimMs}-${durationMs}.mp3`);
    if (!existsSync(output)) {
      const temporary = join(directory, `${randomUUID()}.mp3`);
      try {
        await run(ffmpeg(), [
          '-nostdin', '-v', 'error', '-ss', String(trimMs / 1000), '-i', file,
          '-t', String(durationMs / 1000), '-map', '0:a:0', '-c:a', 'libmp3lame', '-q:a', '2', temporary,
        ]);
        if (await digest(file) !== source) throw new Error(`Music asset ${asset} changed during audition. Run studio music again.`);
        await rename(temporary, output);
      } finally {
        await rm(temporary, { force: true });
      }
    }
    return { asset, startMs, endMs, trimMs, audition: output };
  }));
  const { musicVocals, musicDirection } = cut.brief.diagnosis;
  return { placement: cut.destination.id, direction: musicDirection, vocals: musicVocals, tracks };
}

export async function musicRhythm(root: string, cut: Cut) {
  const selections = await musicSelections(root, cut);
  const tracks = await Promise.all(selections.map(async ({ asset, file, source, trimMs, durationMs, startMs }) => {
    const { bpm, attacks } = await analyzeRhythm(file, trimMs, durationMs);
    if (await digest(file) !== source) throw new Error(`Music asset ${asset} changed during analysis. Run studio rhythm again.`);
    return { asset, startMs, trimMs, durationMs, bpm, attacks: attacks.map(({ atMs, strength }) => ({
      sourceMs: trimMs + atMs, timelineMs: startMs + atMs, strength,
    })) };
  }));
  return { placement: cut.destination.id, tracks };
}

export async function scriptKey(root: string, brief: Cut['brief']) {
  const script = await readFile(await inputFile(root, 'script.md'), 'utf8');
  if (!script.replace(/^#.*$/gm, '').trim()) {
    throw new Error('Write a visual concept first. Narration is optional.');
  }
  const voice = existsSync(join(root, 'voice.json'))
    ? await digest(await inputFile(root, 'voice.json'))
    : undefined;
  return hash([brief, script, voice]);
}

async function fingerprint(root: string, cut: Cut, stage: Stage) {
  if (stage === 'music') {
    const selections = await musicSelections(root, cut);
    const { musicVocals, musicDirection } = cut.brief.diagnosis;
    return hash([musicVocals, musicDirection, selections.map(({ source, trimMs, durationMs }) => [source, trimMs, durationMs])]);
  }
  const script = await scriptKey(root, cut.brief);
  if (stage === 'concept') return script;
  if (stage === 'voice') {
    const tracks = cut.storyboard.audio.filter((t) => t.role === 'voice');
    if (!tracks.length) throw new Error('No narration to audition.');
    return hash([
      script,
      await Promise.all(tracks.map(async (t) => digest(await inputFile(root, cut.used.get(t.asset)!.file)))),
    ]);
  }
  const files = [...cut.used.values()].flatMap((a) => (a.events ? [a.file, a.events] : [a.file]));
  const sources = await Promise.all(files.map(async (f) => digest(await inputFile(root, f))));
  const localMotion = await projectMotion(root);
  const localSources = localMotion && await Promise.all(localMotion.files.map(async (f) => [f, await digest(await inputFile(root, f))]));
  const motion = join(studioRoot, 'src', 'motion');
  const modules = (await readdir(motion, { recursive: true }))
    .filter(file => /\.tsx?$/.test(file)).sort().map(file => join(motion, file));
  const engine = await Promise.all([...modules, ...['src/render.ts', 'src/audio.ts', 'src/sfx.ts', 'package-lock.json']
    .map(file => join(studioRoot, file))].map(file => digest(file)));
  return hash([script, cut.destination.id, cut.storyboard, [...cut.used], sources, engine, localSources]);
}

const receipt = (root: string, id: string, stage: Stage) => join(root, 'reviews', id, stage + '.json');
const movie = (root: string, id: string, stage: Stage) => join(root, 'exports', id, stage, 'video.mp4');
const renderReceipt = z.object({ key: z.string(), video: z.string() });

export const proofFolder = (index: number) => index === 0 ? 'proof' : `proof-${index + 1}`;

export async function renderedVideoKey(video: string, proofCount = 0) {
  const opening = await digest(video);
  if (!proofCount) return opening;
  const proofs = await Promise.all(Array.from({ length: proofCount }, (_, index) =>
    digest(join(dirname(video), proofFolder(index), 'video.mp4')),
  ));
  return hash([opening, ...proofs]);
}

const delegationFile = (root: string) => join(root, 'review-delegation.json');
const delegationSchema = z.object({ instruction: z.string().trim().min(1), recordedAt: z.string() });

export async function delegateReviews(root: string, instruction: string) {
  await saveJson(delegationFile(root), delegationSchema.parse({ instruction, recordedAt: new Date().toISOString() }));
}

export async function reviewerFor(root: string, legacy?: string) {
  if (existsSync(delegationFile(root))) {
    delegationSchema.parse(await json(delegationFile(root)));
    return 'editor';
  }
  return legacy ? 'editor' : 'user';
}

export async function requireReview(root: string, id: string, stage: Stage, key: string, proofCount = 0) {
  const record = await readReview(root, id, stage);
  if (record?.key === key && record.rejected) {
    throw new Error(`The ${stage} was rejected. Address the recorded feedback before continuing: ${record.note}`);
  }
  try {
    if (
      record?.key === key &&
      (stage === 'concept' || stage === 'voice' || stage === 'music' ||
        record.video === (await renderedVideoKey(movie(root, id, stage), proofCount)))
    ) {
      return;
    }
  } catch {
    /* Missing or stale reviews must block production. */
  }
  throw new Error('Missing or outdated ' + stage + ' review for ' + id + '. Stop and review this stage.');
}

async function readReview(root: string, id: string, stage: Stage) {
  const file = receipt(root, id, stage);
  if (!existsSync(file)) return undefined;
  try {
    return z.object({
      key: z.string(), note: z.string().min(8), video: z.string().optional(), rejected: z.literal(true).optional(),
    }).parse(await json(file));
  } catch {
    return undefined;
  }
}

export async function rejectReview(root: string, id: string, stage: 'sample' | 'draft', note: string) {
  if (!note.startsWith('user:') || note.slice(5).trim().length < 8) {
    throw new Error('Record the user feedback as "user: specific revision".');
  }
  const cut = await loadProject(root, id);
  const key = await fingerprint(root, cut, stage);
  await saveJson(receipt(root, id, stage), { key, note, rejected: true, at: new Date().toISOString() });
}

export async function checkStage(root: string, cut: Cut, stage: 'sample' | 'draft' | 'final') {
  const requireStage = async (name: Stage) => requireReview(root, cut.destination.id, name, await fingerprint(root, cut, name));
  await requireStage('concept');
  const issues = critique(cut);
  if (issues.length) throw new Error(issues.join('\n'));
  if (cut.storyboard.audio.some((t) => t.role === 'voice')) await requireStage('voice');
  if (musicTracks(cut).length) await requireStage('music');
  const key = await fingerprint(root, cut, 'draft');
  if (stage !== 'sample') await requireReview(root, cut.destination.id, 'sample', key, sampleProofRanges(cut.storyboard.sampleProof).length);
  if (stage === 'final') await requireReview(root, cut.destination.id, 'draft', key);
  return key;
}

export async function recordReview(root: string, id: string, stage: Stage, note: string) {
  const brief = briefSchema.parse(await json(join(root, 'brief.json')));
  if (!brief.placements.some((p) => p.id === id)) throw new Error('Unknown placement.');
  const reviewer = await reviewerFor(root, brief.fullProductionRequest);
  const pending = intake(brief, reviewer === 'editor').pending;
  if (pending.length) throw new Error('Finish intake before approval: ' + pending.map((q) => q.field).join(', '));
  if (!note.startsWith(reviewer + ':') || note.slice(reviewer.length + 1).trim().length < 8) {
    throw new Error('Record actual feedback as "' + reviewer + ': specific review evidence".');
  }
  let key = await scriptKey(root, brief);
  let video;
  if (stage !== 'concept') {
    await requireReview(root, id, 'concept', key);
    const cut = await loadProject(root, id);
    if (stage === 'sample' || stage === 'draft') {
      key = await checkStage(root, cut, stage);
      const path = movie(root, id, stage);
      const rendered = renderReceipt.parse(await json(path + '.json'));
      video = await renderedVideoKey(path, stage === 'sample' ? sampleProofRanges(cut.storyboard.sampleProof).length : 0);
      if (key !== rendered.key || video !== rendered.video) {
        throw new Error('Review the current render first.');
      }
    } else {
      key = await fingerprint(root, cut, stage);
    }
  }
  const previous = await readReview(root, id, stage);
  if (previous?.rejected && previous.key === key && reviewer === 'editor') {
    throw new Error(`The user rejected this ${stage}. Revise the cut before approving it.`);
  }
  await saveJson(receipt(root, id, stage), { key, video, note, at: new Date().toISOString() });
}

export async function productionStatus(root: string, placement?: string) {
  const raw = z.record(z.string(), z.unknown()).parse(await json(join(root, 'brief.json')));
  const reviewer = await reviewerFor(root, typeof raw.fullProductionRequest === 'string' ? raw.fullProductionRequest : undefined);
  const round = intake(raw, reviewer === 'editor');
  if (round.questions.length || round.issues.length) {
    return { reviewer, next: 'intake', questions: round.questions, issues: round.questions.length ? [] : round.issues };
  }
  const brief = briefSchema.parse(raw);
  const id = placement ?? brief.placements[0].id;
  if (!brief.placements.some((target) => target.id === id)) throw new Error('Unknown placement.');
  const approved: Stage[] = [];
  let next = 'review concept';
  try {
    const script = await scriptKey(root, brief);
    await requireReview(root, id, 'concept', script);
    approved.push('concept');
    next = 'prepare storyboard and review voice if used';
    const cut = await loadProject(root, id);
    if (cut.storyboard.audio.some(({ role }) => role === 'voice')) {
      await requireReview(root, id, 'voice', await fingerprint(root, cut, 'voice'));
      approved.push('voice');
    }
    next = 'prepare or review music';
    const issues = critique(cut);
    if (issues.length) {
      next = 'resolve storyboard and audio';
      throw new Error(issues.join('\n'));
    }
    if (musicTracks(cut).length) {
      await requireReview(root, id, 'music', await fingerprint(root, cut, 'music'));
      approved.push('music');
    }
    next = 'render or review opening sample';
    await checkStage(root, cut, 'draft');
    approved.push('sample');
    next = 'render or review full draft';
    const key = await checkStage(root, cut, 'final');
    approved.push('draft');
    next = 'render final export';
    const path = join(root, 'exports', id, 'final', 'video.mp4');
    if (existsSync(path) && existsSync(path + '.json')) {
      const final = renderReceipt.parse(await json(path + '.json'));
      if (final.key === key && final.video === await renderedVideoKey(path)) {
        return { placement: id, reviewer, approved, next: 'deliver verified final', export: path };
      }
    }
  } catch (error) {
    return { placement: id, reviewer, approved, next, detail: (error as Error).message };
  }
  return { placement: id, reviewer, approved, next };
}

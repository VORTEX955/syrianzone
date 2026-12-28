import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { saveCaptions, transcribe } from './audio.ts';
import { ensureStudioHdris, syncStudioSfx } from './cache.ts';
import { record } from './capture.ts';
import { placements, sharedResources, stories } from './catalog.ts';
import { auditionMusic, critique, delegateReviews, musicRhythm, productionStatus, recordReview, rejectReview, reviewerFor, stages } from './editorial.ts';
import { intake } from './intake.ts';
import { initialize, inputFile, json, loadProject, projectPath, saveJson, studioRoot } from './project.ts';
import {
  checkTools,
  compose,
  effectiveFps,
  openStudioPreview,
  render,
  renderShowcase,
  review,
  signature,
  still,
  syncBrandAssets,
  verify,
} from './render.ts';
import { cueSchema, openingSampleMs, storyboardSchema } from './schema.ts';
import { exportScript } from './voice.ts';

const help = `Syrian Zone Video Studio (Remotion 4 + Three.js + GSAP + Lottie)

  catalog
  doctor
  studio [PROJECT] [PLACEMENT]
  showcase BRAND_COMPOSITION [OUT_FILE]
  init PROJECT
  intake [PROJECT]
  status PROJECT [PLACEMENT]
  delegate PROJECT "user instruction to handle remaining reviews"
  validate PROJECT [PLACEMENT]
  capture PROJECT RECIPE [--refresh]
  script PROJECT [plain|tagged|eleven-v3|eleven-v4]
  audio PROJECT INPUT ar|en [REFERENCE]
  music PROJECT [PLACEMENT]
  rhythm PROJECT [PLACEMENT]
  sync PROJECT CUES [PLACEMENT]
  signature PROJECT
  compose PROJECT [PLACEMENT]
  preview [PROJECT] [PLACEMENT]
  critique PROJECT [PLACEMENT]
  accept PROJECT PLACEMENT concept|voice|music|sample|draft "user: review evidence"
  reject PROJECT PLACEMENT sample|draft "user: specific revision"
  sample PROJECT [PLACEMENT]
  draft PROJECT [PLACEMENT]
  render PROJECT [PLACEMENT]
  still PROJECT PLACEMENT TIME_MS [sample|draft|final]
  review PROJECT PLACEMENT [sample|draft|final]
  verify PROJECT PLACEMENT [sample|draft|final]

Run with node src/cli.ts or npm run studio. See README.md for workflow.`;

function argument(value: string | undefined, name: string) {
  if (!value) throw new Error(`Missing ${name}. Run studio help for usage.`);
  return value;
}

function showIntake(brief: unknown, delegated = false) {
  const { phase, story, next, editorialDirection, questions, issues } = intake(brief, delegated);
  console.log(JSON.stringify({ phase, story, next, editorialDirection, questions, issues: questions.length ? [] : issues }, null, 2));
}

async function sync(root: string, file: string, placement?: string) {
  const cut = await loadProject(root, placement);
  const track = cut.storyboard.audio.find(({ role }) => role === 'voice');
  if (!track) throw new Error('Add a voice track to the storyboard before syncing captions.');
  const lines = z
    .array(cueSchema)
    .parse(await json(await inputFile(root, file)))
    .map((cue) => {
      const shift = track.startMs - track.trimMs;
      const startMs = Math.max(track.startMs, cue.startMs + shift);
      const endMs = Math.min(track.endMs, cue.endMs + shift);
      const words = cue.words
        ?.map((word) => ({
          ...word,
          startMs: Math.max(startMs, word.startMs + shift),
          endMs: Math.min(endMs, word.endMs + shift),
        }))
        .filter((word) => word.startMs < word.endMs);
      return { ...cue, startMs, endMs, words };
    })
    .filter((cue) => cue.startMs < cue.endMs);
  if (!lines.length) throw new Error('The transcript contains no lines in this voice track window.');
  const hintFile = join(root, 'speech-anchors.json');
  const hints = existsSync(hintFile)
    ? z.record(z.string(), z.number().int().positive()).parse(await json(hintFile))
    : {};
  const scenes = cut.storyboard.scenes.map((scene, i) => {
    const anchor = hints[scene.id];
    if (anchor === undefined) return { ...scene };
    if (i === 0 || !lines[anchor - 1]) {
      throw new Error(`Invalid speech anchor for ${scene.id}. The opening begins at zero.`);
    }
    return { ...scene, startMs: lines[anchor - 1].startMs };
  });
  for (const [i, scene] of scenes.entries()) scene.endMs = scenes[i + 1]?.startMs ?? scene.endMs;
  const synced = storyboardSchema.parse({ ...cut.storyboard, approved: false, scenes, captions: lines });
  const name = placement ? `storyboard.${placement}.json` : 'storyboard.json';
  await saveJson(join(root, name), synced);
  await saveCaptions(root, synced.captions);
  console.log(`Synced ${lines.length} caption lines to ${name}.`);
}

async function main() {
  const localSettings = join(studioRoot, '.env.local');
  if (existsSync(localSettings)) process.loadEnvFile(localSettings);
  const [command = 'help', project, first, second, third] = process.argv.slice(2);
  if (['help', '--help', '-h'].includes(command)) {
    console.log(help);
    return;
  }
  if (command === 'catalog') {
    console.log(JSON.stringify({ stories, placements, resources: sharedResources }, null, 2));
    return;
  }
  if (command === 'doctor') {
    const publicDir = join(studioRoot, 'public');
    await syncBrandAssets(publicDir);
    const hdris = await ensureStudioHdris(publicDir);
    for (const { file, source } of hdris) console.log(`HDRI ${file}: ${source} (.cache/hdri)`);
    await syncStudioSfx(publicDir);
    console.log('Brand SFX cache: ready (.cache/sfx)');
    await checkTools();
    return;
  }
  if (command === 'studio' || (command === 'preview' && !project)) {
    await openStudioPreview(project ? projectPath(project) : undefined, first);
    return;
  }
  if (command === 'showcase') {
    const id = z
      .enum([
        'MadarIntro',
        'MadarIntroDark',
        'MadarIntroTransparent',
        'MadarOutro',
        'MadarOutroTransparent',
      ])
      .parse(project);
    const defaultExt = id.includes('Transparent') ? '.webm' : '.mp4';
    const out = first ?? join(studioRoot, 'projects', '_showcases', `${id}${defaultExt}`);
    console.log(await renderShowcase(id, out));
    return;
  }
  if (command === 'intake' && !project) {
    showIntake({});
    return;
  }
  const root = projectPath(argument(project, 'project'));
  if (command === 'init') {
    await initialize(root);
    console.log(root);
    return;
  }
  if (!existsSync(root)) throw new Error(`Project does not exist: ${root}`);
  switch (command) {
    case 'intake':
      showIntake(await json(join(root, 'brief.json')), await reviewerFor(root) === 'editor');
      break;
    case 'status':
      console.log(JSON.stringify(await productionStatus(root, first), null, 2));
      break;
    case 'delegate':
      await delegateReviews(root, argument(first, 'the user’s review delegation'));
      console.log('Remaining reviews assigned to the editor. Existing approvals stay with their original reviewer.');
      break;
    case 'validate': {
      const cut = await loadProject(root, first);
      console.log(`${cut.brief.title} · ${cut.destination.id} · ${cut.format} · ${cut.storyboard.scenes.length} scenes`);
      break;
    }
    case 'capture':
      await record(root, argument(first, 'capture recipe name'), second === '--refresh');
      break;
    case 'script':
      console.log(await exportScript(root, first));
      break;
    case 'audio':
      await transcribe(root, argument(first, 'input file'), z.enum(['ar', 'en']).parse(second), third);
      break;
    case 'music':
      console.log(JSON.stringify(await auditionMusic(root, await loadProject(root, first)), null, 2));
      break;
    case 'rhythm':
      console.log(JSON.stringify(await musicRhythm(root, await loadProject(root, first)), null, 2));
      break;
    case 'sync':
      await sync(root, argument(first, 'caption source'), second);
      break;
    case 'signature':
      console.log(await signature(root, first === '--transparent'));
      break;
    case 'compose': {
      const cut = await compose(root, first, 'look');
      console.log(join(cut.output, 'props.json'));
      break;
    }
    case 'preview':
      await openStudioPreview(root, first);
      break;
    case 'critique': {
      const cut = await loadProject(root, first);
      const flags = critique(cut);
      console.log(flags.join('\n') || 'No structural flags. Editorial and listening review still required.');
      const boundaries = cut.storyboard.scenes.slice(1);
      if (['marketing', 'showcase'].includes(cut.brief.story) &&
          boundaries.length && boundaries.every(({ transition }) => transition === 'cut')) {
        console.log('All storyboard boundaries use direct cuts. At playback, check that action or sound carries the intended handoffs.');
      }
      break;
    }
    case 'accept':
      await recordReview(root, argument(first, 'placement'), stages.parse(second), argument(third, 'feedback'));
      break;
    case 'reject':
      await rejectReview(root, argument(first, 'placement'), z.enum(['sample', 'draft']).parse(second), argument(third, 'feedback'));
      break;
    case 'sample':
    case 'draft':
    case 'render':
      await render(root, first, command === 'render' ? 'final' : command);
      break;
    case 'still':
    case 'review':
    case 'verify': {
      const cut = await loadProject(root, first);
      const mode = z.enum(['sample', 'draft', 'final']).parse((command === 'still' ? third : second) ?? 'draft');
      const directory = join(root, 'exports', cut.destination.id, mode);
      const video = join(directory, 'video.mp4');
      if (!existsSync(video)) throw new Error(`Render a ${mode} export first: ${video}`);
      if (command === 'still') {
        const time = Number(argument(second, 'time in milliseconds'));
        await still(video, time, join(directory, 'stills', `${time}.png`));
      } else if (command === 'review') {
        const end = mode === 'sample' ? openingSampleMs : Infinity;
        await review(
          video,
          cut.storyboard.scenes
            .filter((s) => s.startMs < end)
            .map((s) => ({ ...s, endMs: Math.min(end, s.endMs) })),
          directory,
          cut.safe,
        );
      } else {
        const scale = mode !== 'final' ? 0.5 : 1;
        await verify(
          video,
          Math.round((cut.dimensions[0] * scale) / 2) * 2,
          Math.round((cut.dimensions[1] * scale) / 2) * 2,
          Math.min(mode === 'sample' ? openingSampleMs : Infinity, cut.storyboard.scenes.at(-1)!.endMs),
          effectiveFps(cut.brief.fps, mode),
        );
        console.log(join(directory, 'verification.json'));
      }
      break;
    }
    default:
      throw new Error(`Unknown command: ${command}. Run studio help for usage.`);
  }
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});

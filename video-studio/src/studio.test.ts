import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseWhisper, subtitle } from './audio.ts';
import { cacheSfxFile, ensureStudioHdris, resolveCachedSfx } from './cache.ts';
import { intake } from './intake.ts';
import { boundsInViewport, interactionsInWindow, withinCursorTarget } from './interaction.ts';
import { carryVectorPose, illustrationLayers, vectorPose } from './motion/vector.ts';
import { inside, loadProject, saveJson } from './project.ts';
import { effectiveFps, renderConcurrency, safeAreaFilter } from './render.ts';
import { locateRhythm } from './rhythm.ts';
import { captureSchema, storyboardSchema } from './schema.ts';
import { mixSfxVolume, placeSfx, resolveSfx, sfxName, studioSounds } from './sfx.ts';

const brief = {
  title: 'Sample', story: 'tutorial', audience: 'Residents', objective: 'Find a route',
  subject: 'Transit', voice: 'none', creativeDirection: 'delegated',
  placements: [{ id: 'site-help', distribution: 'internal' }],
};
const scene = { id: 'intro', kind: 'hook', title: 'البداية', startMs: 0, endMs: 2000 };

test('captured click and key stay aligned after trimming through a previous click', () => {
  const pointer = { x: 0.3, y: 0.8 };
  const captured = [
    { ...pointer, type: 'click', atMs: 300 },
    { ...pointer, type: 'key', key: 'Enter', atMs: 1100 },
    { ...pointer, type: 'click', atMs: 1450 },
    { ...pointer, type: 'click', atMs: 2200 },
  ] as const;
  assert.deepEqual(interactionsInWindow([...captured], 1000, 1200), [
    { ...pointer, type: 'move', atMs: 0 },
    { ...pointer, type: 'key', key: 'Enter', atMs: 100 },
    { ...pointer, type: 'click', atMs: 450 },
  ]);
});

test('capture recipes support site themes and unique observable desktop checkpoints', () => {
  const slider = { role: 'slider', name: 'Compare' };
  const recipe = {
    url: 'http://localhost:8000/atlas', width: 720, height: 480, theme: 'damascus-rose', ready: slider,
    actions: [
      { type: 'drag', target: slider, toX: 0.75 },
      { type: 'expect', target: slider, checkpoint: 'after', state: { name: 'aria-valuetext', value: '50%', not: true } },
    ],
  };
  assert.ok(captureSchema.safeParse(recipe).success);
  assert.ok(!captureSchema.safeParse({ ...recipe, mode: 'mobile' }).success);
  assert.ok(!captureSchema.safeParse({ ...recipe, actions: [...recipe.actions, recipe.actions[1]] }).success);
});

test('cursor shape changes at the bounds of a clickable control', () => {
  const targets = [{ x: .4, y: .3, width: .2, height: .1 }];
  assert.equal(withinCursorTarget(.399, .35, targets), false);
  assert.equal(withinCursorTarget(.4, .35, targets), true);
  assert.equal(withinCursorTarget(.53, .35, targets), true);
  assert.equal(withinCursorTarget(.601, .35, targets), false);
});

test('an effects plan does not implicitly choose silence for marketing music', () => {
  assert.ok(intake({
    ...brief, story: 'marketing', diagnosis: { sound: 'Interface effects' },
  }).pending.some(({ field }) => field === 'music'));
});

test('intake asks for the evidence needed by a science cut', () => {
  const review = intake({ ...brief, story: 'science', voice: 'none' });
  assert.ok(review.pending.some(q => q.field === 'proof' && q.ask.includes('المصدر')));
  assert.ok(review.pending.some(q => q.field === 'site-help.size'));
  assert.ok(!review.pending.some(q => q.group === 'الصوت' && !['sound', 'music'].includes(q.field)));
});

test('music intake keeps the source decision and leaves beat timing to the producer', () => {
  const fields = (diagnosis: Record<string, string>, delegated = false) =>
    intake({ ...brief, diagnosis }, delegated).pending.filter(q => q.group === 'الصوت').map(q => q.field);
  assert.deepEqual(fields({}), ['music', 'sound']);
  assert.deepEqual(fields({ sound: 'existing audio plan' }), []);
  assert.deepEqual(fields({ music: 'none', musicSync: 'beat' }), ['sound']);
  assert.deepEqual(fields({ music: 'provided', musicSync: 'beat' }), ['musicFile', 'sound']);
  assert.deepEqual(fields({ music: 'provided', musicFile: 'originals/song.wav', sound: 'natural audio' }), []);
  assert.deepEqual(fields({ musicFile: 'originals/song.wav', sound: 'natural audio' }), []);
  assert.deepEqual(fields({ music: 'select' }), ['musicDirection', 'sound']);
  assert.deepEqual(fields({ music: 'select', musicDirection: 'editor chooses', sound: 'original audio' }), []);
  assert.deepEqual(fields({ music: 'select', sound: 'original audio' }, true), []);
  assert.deepEqual(fields({ music: 'provided', musicFile: 'originals/song.wav', musicSync: 'beat', musicAnchors: 'reveal at chorus', sound: 'use exact supplied cut' }), []);
});

test('rejects timeline gaps, unmapped scope, and overlapping caption lines', () => {
  assert.equal(storyboardSchema.safeParse({
    scenes: [scene, { ...scene, id: 'next', startMs: 2001, endMs: 4000 }],
  }).success, false);
  assert.equal(storyboardSchema.safeParse({
    scenes: [scene], captions: [{ text: 'a', startMs: 0, endMs: 900 }, { text: 'b', startMs: 800, endMs: 1500 }],
  }).success, false);
  assert.throws(() => inside(join(tmpdir(), 'sample'), '../another'), /escapes/);
});

test('placement override selects the edited cut and review assets cannot publish', async () => {
  const root = await mkdtemp(join(tmpdir(), 'sz-video-'));
  try {
    await saveJson(join(root, 'brief.json'), brief);
    await saveJson(join(root, 'storyboard.json'), { scenes: [scene] });
    await saveJson(join(root, 'storyboard.site-help.json'), { scenes: [{ ...scene, kind: 'screen', asset: 'shot' }] });
    await saveJson(join(root, 'assets.json'), { shot: { file: 'capture.png', kind: 'image', status: 'review', source: 'Test fixture', usage: [] } });
    await writeFile(join(root, 'capture.png'), '');
    assert.equal((await loadProject(root, 'site-help')).storyboard.scenes[0].kind, 'screen');
    await assert.rejects(loadProject(root, 'site-help', true), /no clearance/);
    await assert.rejects(loadProject(root, '../..'), /missing from the brief/);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test('interaction proof must come from verified checkpoints visible in the edited take', async () => {
  const root = await mkdtemp(join(tmpdir(), 'sz-interaction-'));
  try {
    const target = { role: 'button', name: 'Example choice' };
    await saveJson(join(root, 'brief.json'), brief);
    await saveJson(join(root, 'assets.json'), {
      take: { file: 'take.webm', events: 'events.json', kind: 'video', status: 'review', source: 'Fixture' },
    });
    await writeFile(join(root, 'take.webm'), '');
    await saveJson(join(root, 'events.json'), { width: 640, height: 360, events: [], checkpoints: [
      { id: 'before', atMs: 350, target, state: { name: 'aria-pressed', value: 'false' }, actualValue: 'false' },
      { id: 'after', atMs: 1000, target, state: { name: 'aria-pressed', value: 'true' }, actualValue: 'true',
        bounds: { x: .5, y: .25, width: .25, height: .25 }, text: 'Selected', snapshot: 'after.png' },
    ] });
    const shot = { ...scene, kind: 'screen', asset: 'take', interactionProof: ['before', 'after'], mediaInMs: 300,
      focusCheckpoint: { id: 'after', zoom: 1.5 } };
    const setShot = (value: object) => saveJson(join(root, 'storyboard.json'), { scenes: [value] });
    await setShot(shot);
    const cut = await loadProject(root, 'site-help');
    assert.deepEqual(cut.storyboard.scenes[0].focus, { x: .625, y: .375, zoom: 1.5, atMs: 700 });
    await setShot({ ...shot, focusCheckpoint: { id: 'before', zoom: 1.5 } });
    await assert.rejects(loadProject(root, 'site-help'), /capture bounds for checkpoint before/);
    await setShot({ ...shot, mediaInMs: 500 });
    await assert.rejects(loadProject(root, 'site-help'), /in-range interaction checkpoint before/);
    await setShot({ ...shot, interactionProof: ['before', 'fake'] });
    await assert.rejects(loadProject(root, 'site-help'), /in-range interaction checkpoint fake/);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test('illustration style frames animate layers and share event timing with sound', () => {
  const firstPath = 'M0 0 L20 0 L20 40 Z';
  const lastPath = 'M0 0 L40 0 L40 40 Z';
  const opening = { ...scene, kind: 'illustration', transition: 'cut', cues: { change: 1000 },
    accents: [{ atMs: { cue: 'change', offsetMs: -100 }, sound: 'confirm' }],
    artwork: [{ id: 'shape', path: firstPath, travel: { path: 'M0 0 L 100 100', align: true },
      mask: { x: 0, y: 0, width: 50, height: 50, from: 'left' } }],
    styleFrames: [
      { atMs: 0, layers: { shape: { x: 5, y: 20, reveal: 0 } } },
      { atMs: { cue: 'change' }, layers: { shape: { x: 5, y: 20, progress: 1, reveal: 1, path: lastPath, ease: 'linear' } } },
    ],
  };
  const landing = { ...scene, id: 'landing', startMs: 2000, endMs: 3500, kind: 'illustration', transition: 'cut',
    artwork: [{ id: 'shape', path: lastPath, carryMs: 500, frames: [{ atMs: 0, x: 300, y: 200 }] }],
  };
  const { scenes } = storyboardSchema.parse({ scenes: [opening, landing] });
  assert.equal(scenes[0].accents[0].atMs, 900);
  const [layer] = illustrationLayers(scenes[0]);
  const halfway = vectorPose(layer, 500, 60)!;
  assert.ok(Math.abs(halfway.x - 55) < 1e-6 && Math.abs(halfway.y - 70) < 1e-6);
  assert.ok(Math.abs(halfway.rotate - 45) < 1e-6);
  assert.equal(halfway.reveal, .5);
  assert.notEqual(halfway.path, firstPath);
  assert.notEqual(halfway.path, lastPath);
  assert.equal(layer.frames[1].atMs, 1000);
  const ending = vectorPose(layer, 1990, 60)!;
  const next = vectorPose(illustrationLayers(scenes[1])[0], 0, 60)!;
  assert.equal(carryVectorPose(ending, next, 0, 500).x, ending.x);
  assert.equal(carryVectorPose(ending, next, 500, 500).x, next.x);
  assert.ok(!storyboardSchema.safeParse({ scenes: [{ ...opening, cues: {} }, landing] }).success);
  assert.ok(!storyboardSchema.safeParse({ scenes: [{ ...landing, startMs: 0 }] }).success);
  const moved = storyboardSchema.parse({ scenes: [{ ...opening, cues: { change: 1200 } }, landing] });
  assert.equal(moved.scenes[0].accents[0].atMs, 1100);
  assert.equal(illustrationLayers(moved.scenes[0])[0].frames[1].atMs, 1200);
});

test('rhythm detection reports measured attacks and a pulse only with repeated evidence', () => {
  const levels = Array<number>(420).fill(-80);
  for (let sample = 22; sample < 420; sample += 50) levels[sample] = -12;
  const measured = locateRhythm(levels);
  assert.equal(measured.bpm, 120);
  assert.deepEqual(measured.attacks.slice(0, 3).map(({ atMs }) => atMs), [220, 720, 1220]);
  assert.deepEqual(locateRhythm(Array<number>(100).fill(-80)), { bpm: null, attacks: [] });
  assert.deepEqual(boundsInViewport({ x: -10, y: 50, width: 40, height: 80 }, 100, 100),
    { x: 0, y: .5, width: .3, height: .5 });
  assert.equal(boundsInViewport({ x: -50, y: 50, width: 40, height: 80 }, 100, 100), undefined);
});

test('Whisper segment times and Arabic captions survive SRT and VTT export', () => {
  const speech = parseWhisper({ transcription: [{ text: ' أهلًا بكم ', offsets: { from: 120, to: 1310 } }] });
  assert.equal(speech.text, 'أهلًا بكم');
  assert.match(subtitle(speech.captions, 'srt'), /00:00:00,120 --> 00:00:01,310\nأهلًا بكم/);
  assert.match(subtitle(speech.captions, 'vtt'), /^WEBVTT\n\n00:00:00.120/);
});

test('Remotion schema supports custom compositions, native 3D devices, spring vectors, and new transitions', () => {
  const res = storyboardSchema.safeParse({
    scenes: [
      { id: 'c1', kind: 'composition', component: 'CustomScene', title: 'Custom', startMs: 0, endMs: 2000, transition: 'zoom-through' },
      { id: 'd3', kind: 'device3d', deviceModel: 'phone', title: '3D Phone', startMs: 2000, endMs: 4500, transition: 'whip', motionBlur: true },
      {
        id: 'v1', kind: 'illustration', title: 'Spring Vector', startMs: 4500, endMs: 6500, transition: 'blur-swap',
        artwork: [{ icon: 'spark', finish: 'neon', glow: true, frames: [{ atMs: 0, x: 500, y: 500, blur: 8, ease: 'spring' }] }],
        accents: [{ atMs: 120, sound: 'whoosh' }, { atMs: 500, sound: 'pop' }],
      },
    ],
  });
  assert.equal(res.success, true);
});

test('Storyboard cue names select a stable sound and align the sync point', async () => {
  const pick = await resolveSfx([]);
  const first = pick('whoosh');
  const second = pick('whoosh');
  assert.match(first.src, /^https:\/\/raw\.githubusercontent\.com\/wyzowl\/sfx-kit\//);
  assert.equal(first.src, second.src);
  const click = pick('click');
  assert.notEqual(click.src, pick('latch').src);
  assert.equal(pick('click').src, click.src);
  assert.equal(studioSounds.riser[0].syncMs, 982);
  assert.deepEqual(placeSfx(first, 100, 200), { startMs: 1, endMs: 200, trimMs: 0 });
  assert.deepEqual(placeSfx(first, 20, 200), { startMs: 0, endMs: 171, trimMs: 79 });
  assert.equal(sfxName.parse('wyzowl:swipe-fast-soft'), 'wyzowl:swipe-fast-soft');
  assert.equal(sfxName.safeParse('wyzowl:../sound').success, false);
});

test('SFX are slightly softer and sit lower when voice or music overlaps', () => {
  const cue = { startMs: 100, endMs: 200 };
  assert.equal(mixSfxVolume(0.5, cue, []), 0.45);
  assert.equal(mixSfxVolume(0.5, cue, [{ startMs: 0, endMs: 100 }]), 0.45);
  assert.equal(mixSfxVolume(0.5, cue, [{ startMs: 150, endMs: 250 }]), 0.4);
});

test('SFX cache serves repeat calls offline and HDRI cache verifies SHA-256 checksums', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'sz-cache-'));
  try {
    let fetches = 0;
    const sfxDir = join(dir, 'sfx');
    const cue = studioSounds.click[0];
    const fetcher = async () => {
      fetches++;
      return new Uint8Array([82, 73, 70, 70]);
    };
    const first = await cacheSfxFile(cue, { cacheDir: sfxDir, fetcher });
    const second = await cacheSfxFile(cue, { cacheDir: sfxDir, fetcher });
    assert.equal(first, second);
    assert.equal(fetches, 1);

    let catalogFetches = 0;
    const catalogPayload = new TextEncoder().encode(JSON.stringify({
      license: 'CC0-1.0',
      sounds: [{ id: 'test-pop', file: 'sounds/pops/test-pop.wav', duration: 0.2, sync: { at: 0.01 } }],
    }));
    const catalogFetcher = async () => {
      catalogFetches++;
      return catalogPayload;
    };
    const pick1 = await resolveCachedSfx(['wyzowl:test-pop'], { cacheDir: sfxDir, fetcher: catalogFetcher });
    const pick2 = await resolveCachedSfx(['wyzowl:test-pop'], { cacheDir: sfxDir, fetcher: catalogFetcher });
    assert.equal(pick1('wyzowl:test-pop').file, 'sounds/pops/test-pop.wav');
    assert.equal(pick2('wyzowl:test-pop').syncMs, 10);
    assert.equal(catalogFetches, 1);

    // Corrupted HDRI download must be rejected when cache and seed are absent
    await assert.rejects(
      ensureStudioHdris(join(dir, 'public'), {
        cacheDir: join(dir, 'hdri-bad'),
        seedDir: join(dir, 'no-seed'),
        fetcher: async () => new Uint8Array([1, 2, 3]),
      }),
      /Checksum mismatch/,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('preview modes cap fps at 30 while final keeps brief fps, and safe-area review filter draws bounds', () => {
  assert.equal(effectiveFps(60, 'sample'), 30);
  assert.equal(effectiveFps(60, 'proof'), 30);
  assert.equal(effectiveFps(60, 'draft'), 30);
  assert.equal(effectiveFps(60, 'final'), 60);
  assert.equal(effectiveFps(60, 'look'), 60);
  assert.equal(effectiveFps(30, 'final'), 30);

  assert.equal(renderConcurrency('final', undefined, 8), 4);
  assert.equal(renderConcurrency('draft', undefined, 8), 2);
  assert.equal(renderConcurrency('final', '1', 8), 1);
  assert.equal(renderConcurrency('final', '6', 8), 6);
  assert.equal(renderConcurrency('final', '9999', 8), 8);
  assert.equal(renderConcurrency('final', '9999', 32), 12);
  assert.equal(renderConcurrency('final', '-5', 8), 4);
  assert.equal(renderConcurrency('draft', '0', 8), 2);
  assert.equal(renderConcurrency('final', 'abc', 8), 4);
  assert.equal(renderConcurrency('final', '2.5', 8), 4);
  assert.equal(renderConcurrency('final', undefined, 2), 2);

  const filter = safeAreaFilter([14, 14, 35, 10]);
  assert.match(filter, /drawbox=x=0:y=0:w=iw:h=ih\*0\.1400:color=red@0\.22:t=fill/);
  assert.match(filter, /drawbox=x=0:y=ih\*0\.6500:w=iw:h=ih\*0\.3500:color=red@0\.22:t=fill/);
  assert.match(filter, /drawbox=x=iw\*0\.1000:y=ih\*0\.1400:w=iw\*0\.7600:h=ih\*0\.5100:color=yellow@0\.85:t=2/);

  const guarded = storyboardSchema.safeParse({
    scenes: [{
      id: 'v1', kind: 'illustration', title: 'Guard', startMs: 0, endMs: 1000,
      artwork: [
        { icon: 'spark', guard: 'overlay', frames: [{ atMs: 0, x: 500, y: 500 }] },
        { label: 'نص', guard: 'copy', frames: [{ atMs: 0, x: 500, y: 700 }] },
      ],
    }],
  });
  assert.equal(guarded.success, true);
});

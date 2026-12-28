import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { auditionMusic, checkStage, critique, delegateReviews, productionStatus, recordReview, rejectReview, renderedVideoKey } from './editorial.ts';
import { intake } from './intake.ts';
import { loadProject, saveJson, studioRoot } from './project.ts';
import { briefSchema, storyboardSchema } from './schema.ts';
import { formatScript } from './voice.ts';

const localSettings = join(studioRoot, '.env.local');
if (existsSync(localSettings)) process.loadEnvFile(localSettings);

test('diagnosis branches by use, explicit dimensions and existing audio', () => {
  const initial = intake({}).questions;
  assert.deepEqual(initial.map(q => q.field), ['subject', 'objective', 'audience', 'story', 'placements']);
  const questions = intake({ story: 'event', placements: [{ id: 'led-wall' }], voice: 'provided' }).pending;
  for (const key of ['recording', 'led-wall.size', 'led-wall.spec', 'proof', 'motion']) assert.ok(questions.some(q => q.field === key));
  assert.ok(!questions.some(q => q.field === 'writeVoice'));
  const brief = { subject: 'Films', objective: 'Book', audience: 'Visitors', placements: [{ id: 'site-help' }], diagnosis: { style: 'UI' } };
  const tutorial = intake({ ...brief, story: 'tutorial' });
  assert.match(tutorial.questions.find(q => q.field === 'proof')!.ask, /الخطوات/);
  assert.equal(tutorial.editorialDirection, undefined);
  assert.ok(!tutorial.pending.some(q => q.field === 'cta'));
  for (const story of ['marketing', 'showcase']) {
    const round = intake({ ...brief, story, diagnosis: {} });
    const fields = round.pending.map(({ field }) => field);
    assert.equal(round.phase, 'editorial');
    assert.ok(round.editorialDirection);
    assert.ok(existsSync(join(studioRoot, '..', round.editorialDirection.guide)));
    assert.ok(!['style', 'proof', 'tone', 'references', 'motion'].some(field => fields.includes(field)));
    assert.ok(fields.includes('music') && fields.includes('review'));
    assert.equal(fields.includes('cta'), story === 'marketing');
  }
  assert.ok(intake({ voice: 'record' }).pending.some(q => q.field === 'writeVoice'));
  for (const writeVoice of ['yes', 'no']) {
    const { pending } = intake({ voice: 'record', diagnosis: { writeVoice } });
    assert.ok(!pending.some(q => q.field === 'writeVoice'));
    assert.equal(pending.some(q => q.field === 'performance'), writeVoice === 'yes');
  }
});

test('plain speech is independent of performance instructions', () => {
  const source = { direction: 'هادئ', beats: [{ text: 'شو الدوام؟', tags: ['[soft]'], eleven: ['curious'] }] };
  assert.equal(formatScript(source).marked, 'شو الدوام؟');
  assert.equal(formatScript(source, 'tagged').marked, '[soft] شو الدوام؟');
  assert.equal(formatScript(source, 'eleven-v3').marked, '[curious] شو الدوام؟');
  assert.equal(formatScript(source, 'eleven-v4').marked, '[curious] شو الدوام؟');
  assert.throws(() => formatScript({ ...source, beats: [{ text: '[soft] hello' }] }));
});

const scene = { id: 'art', kind: 'illustration', startMs: 0, endMs: 2000, title: 'Art' };
const frame = { x: 100, y: 200, atMs: 300 };

test('marketing audio can use music or ambience on its own, or document intentional silence', () => {
  const brief = briefSchema.parse({
    title: 'Film', subject: 'Feature', audience: 'Visitors', objective: 'Show the feature', cta: 'Try it',
    story: 'marketing', voice: 'none', placements: [{ id: 'instagram-reels', distribution: 'organic' }],
  });
  const cut = {
    brief, destination: brief.placements[0], dimensions: [1080, 1920] as [number, number],
    safe: [10, 10, 10, 10] as [number, number, number, number], format: 'portrait' as const, used: new Map(),
  };
  const scenes = [{ id: 'hook', title: 'Reveal', kind: 'hook', treatment: 'headline', lines: ['First', 'Second'], startMs: 0, endMs: 2000 }];
  for (const role of ['music', 'ambience']) {
    const storyboard = storyboardSchema.parse({ scenes, audio: [{ role, asset: 'bed', startMs: 0, endMs: 2000, gain: 0.5 }] });
    assert.deepEqual(critique({ ...cut, storyboard }), []);
  }
  const storyboard = storyboardSchema.parse({ scenes });
  assert.deepEqual(critique({ ...cut, storyboard, brief: { ...brief, silenceReason: 'The reveal is read in silence.' } }), []);
});

test('landscape marketing checks the hook, required music and requested full coverage', () => {
  const brief = briefSchema.parse({
    title: 'Film', subject: 'Feature', audience: 'Visitors', objective: 'Show the feature', cta: 'Try it',
    story: 'marketing', voice: 'none', placements: [{ id: 'x-feed', distribution: 'organic' }],
    diagnosis: { music: 'select', musicCoverage: 'full', musicVocals: 'allowed' },
  });
  const cut = {
    brief, destination: brief.placements[0], dimensions: [1920, 1080] as [number, number],
    safe: [10, 10, 10, 10] as [number, number, number, number], format: 'landscape' as const, used: new Map(),
  };
  const badOpening = storyboardSchema.parse({ scenes: [{ ...scene, kind: 'logo-reveal' }] });
  const flags = critique({ ...cut, storyboard: badOpening }).join('\n');
  assert.match(flags, /designed reveal/);
  assert.match(flags, /audible track/);

  const music = { role: 'music', asset: 'bed', startMs: 0, endMs: 2000 };
  const storyboard = (tracks: object[]) => storyboardSchema.parse({
    scenes: [{ ...scene, kind: 'hook', lines: ['The hook', 'The reveal'] }], audio: tracks,
  });
  assert.match(critique({ ...cut, storyboard: storyboard([{ ...music, endMs: 1000 }]) }).join('\n'), /full timeline/);
  assert.match(critique({ ...cut, storyboard: storyboard([{ ...music, gain: 0 }]) }).join('\n'), /audible track/);
  assert.deepEqual(critique({
    ...cut, storyboard: storyboard([{ ...music, endMs: 1000 }, { ...music, startMs: 1000 }]),
  }), []);
  const title = 'كتالوج نباتي متكامل بمصادر موثقة مع دليل مفصل للعناية والتنبيهات والأصص ومواسم الغرس';
  const custom = { ...scene, kind: 'composition', component: 'Intro' };
  const copy = (endMs: number, text: string) => storyboardSchema.parse({
    audio: [music],
    scenes: [{ ...custom, onScreenCopy: [{ text, startMs: 0, endMs }] }],
  });
  assert.match(critique({ ...cut, storyboard: copy(1100, title) }).join('\n'), /readable hold/);
  assert.deepEqual(critique({ ...cut, storyboard: copy(1500, 'نباتات تناسب بيتك') }), []);
});

test('music audition and sample approvals follow the exact selected audio', async () => {
  const root = await mkdtemp(join(tmpdir(), 'sz-music-'));
  try {
    const id = 'x-feed';
    const brief = {
      title: 'Film', subject: 'Feature', audience: 'Visitors', objective: 'Show the feature', cta: 'Try it',
      story: 'marketing', voice: 'none', placements: [{ id, format: 'landscape', distribution: 'organic' }],
      diagnosis: { music: 'select', musicDirection: 'Use the beat on the reveal.', musicVocals: 'allowed' },
    };
    const diagnosis = { ...Object.fromEntries(intake(brief).pending.map(q => [q.field, 'test decision'])), ...brief.diagnosis };
    await saveJson(join(root, 'brief.json'), { ...brief, diagnosis });
    await saveJson(join(root, 'assets.json'), { bed: { file: 'bed.wav', source: 'test', status: 'review', kind: 'audio' } });
    await writeFile(join(root, 'script.md'), 'The reveal lands on the beat.');

    // Three seconds of PCM test data, with no dependency on an external audio file.
    const samples = Buffer.alloc(3 * 16000 * 2 + 44);
    samples.write('RIFF', 0);
    samples.writeUInt32LE(samples.length - 8, 4);
    samples.write('WAVEfmt ', 8);
    samples.writeUInt32LE(16, 16);
    samples.writeUInt16LE(1, 20);
    samples.writeUInt16LE(1, 22);
    samples.writeUInt32LE(16000, 24);
    samples.writeUInt32LE(32000, 28);
    samples.writeUInt16LE(2, 32);
    samples.writeUInt16LE(16, 34);
    samples.write('data', 36);
    samples.writeUInt32LE(samples.length - 44, 40);
    const file = join(root, 'bed.wav');
    await writeFile(file, samples);

    const setTrack = (trimMs: number) => saveJson(join(root, 'storyboard.json'), {
      scenes: [{ ...scene, kind: 'hook', lines: ['The hook', 'The reveal'] }],
      audio: [{ role: 'music', asset: 'bed', startMs: 0, endMs: 2000, trimMs }],
    });
    const load = () => loadProject(root, id);
    await setTrack(250);
    await recordReview(root, id, 'concept', 'user: agreed to the reveal');
    await assert.rejects(checkStage(root, await load(), 'sample'), /music review/);
    const audition = await auditionMusic(root, await load());
    assert.equal(audition.vocals, 'allowed');
    assert.equal(audition.tracks[0].trimMs, 250);
    await recordReview(root, id, 'music', 'user: approved this excerpt');
    await checkStage(root, await load(), 'sample');
    assert.deepEqual((await productionStatus(root, id)).approved, ['concept', 'music']);
    await setTrack(500);
    await assert.rejects(checkStage(root, await load(), 'sample'), /music review/);
    await setTrack(250);
    samples.writeUInt16LE(1, 44);
    await writeFile(file, samples);
    await assert.rejects(checkStage(root, await load(), 'sample'), /music review/);
    await setTrack(1500);
    await assert.rejects(auditionMusic(root, await load()), /too short/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('artwork rejects markup, unordered poses and audio outside scene', () => {
  const board = (path: string, frames = [frame], atMs = 0) => storyboardSchema.safeParse({
    scenes: [{ ...scene, artwork: [{ path, frames }], accents: [{ sound: 'air', atMs }] }],
  }).success;
  assert.ok(board('M0 0 L10 10'));
  assert.ok(!board('M0 0<script>'));
  assert.ok(!board('M0 0', [frame,frame]));
  assert.ok(!board('M0 0', [frame], 2000));
});

test('delegation cannot skip diagnosis, concept, voice approval or sample. Audio replacement revokes review', async () => {
  const root = await mkdtemp(join(tmpdir(), 'sz-review-'));
  try {
    const brief = { title: 'A', story: 'explainer', audience: 'Students', subject: 'B', objective: 'C', voice: 'provided',
      creativeDirection: 'delegated', placements: [{ id: 'custom', distribution: 'internal', dimensions: [1080,1350] }] };
    const id = 'custom';
    const save = (name: string, value: unknown) => saveJson(join(root, name + '.json'), value);
    await save('brief', brief);
    await writeFile(join(root, 'script.md'), 'Visual direction only');
    const accept = () => recordReview(root,id,'concept','user: agreed to the animation');
    await assert.rejects(accept, /intake/);
    await save('brief', { ...brief, diagnosis: Object.fromEntries(intake(brief).pending.map(q => [q.field, q.field === 'music' ? 'none' : 'test decision'])) });
    await save('storyboard', { scenes: [{ ...scene, artwork: [{ icon: 'pin', frames: [frame] }] }],
      audio: [{ role: 'voice', asset: 'vo', startMs: 0, endMs: 2000 }], captions: [{ startMs: 50, endMs: 1000, text: 'a' }] });
    await save('assets', { vo: { file: 'voice.wav', source: 'test', status: 'review', kind: 'audio' } });
    await writeFile(join(root,'voice.wav'), 'test');
    const cut = await loadProject(root,id);
    assert.equal(cut.format, 'portrait');
    assert.deepEqual(cut.dimensions,[1080,1350]);
    await assert.rejects(checkStage(root,cut,'sample'), /concept/);
    await assert.rejects(recordReview(root,id,'concept','editor: assumed approval'), /user:/);
    await accept();
    await assert.rejects(checkStage(root,cut,'sample'), /voice/);
    await recordReview(root,id,'voice','user: approved this take');
    await checkStage(root,cut,'sample');
    await assert.rejects(checkStage(root,cut,'draft'), /sample/);
    await writeFile(join(root,'voice.wav'), 'different');
    await assert.rejects(checkStage(root,cut,'sample'), /voice/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('late delegation preserves concept approval and all rendered sample proofs bind its approval', async () => {
  const root = await mkdtemp(join(tmpdir(), 'sz-proof-'));
  try {
    const id = 'site-help';
    const brief = { title: 'Proof', story: 'explainer', audience: 'Students', subject: 'Motion', objective: 'Understand the reveal',
      voice: 'none', placements: [{ id, distribution: 'internal', dimensions: [320, 320] }] };
    await saveJson(join(root, 'brief.json'), { ...brief, diagnosis: Object.fromEntries(intake(brief).pending.map(q => [q.field, q.field === 'music' ? 'none' : 'test decision'])) });
    await writeFile(join(root, 'script.md'), 'The first scene establishes the question. The reveal answers it.');
    const opening = { id: 'start', title: 'Opening', kind: 'hook', startMs: 0, endMs: 5000 };
    const later = { id: 'later', title: 'Reveal', kind: 'composition', component: 'Reveal', startMs: 5000, endMs: 8000 };
    const sampleProof = { startMs: 5500, endMs: 6500, reason: 'Reveal with the key movement' };
    const secondProof = { startMs: 7000, endMs: 7900, reason: 'Show the real interaction' };
    assert.ok(!storyboardSchema.safeParse({ scenes: [opening, later], sampleProof: { ...sampleProof, endMs: 8500 } }).success);
    assert.ok(!storyboardSchema.safeParse({ scenes: [opening, later], sampleProof: [secondProof, sampleProof] }).success);
    assert.ok(storyboardSchema.safeParse({ scenes: [opening, later], sampleProof }).success);
    await saveJson(join(root, 'storyboard.json'), { scenes: [opening, later], sampleProof: [sampleProof, secondProof] });
    await saveJson(join(root, 'assets.json'), {});
    await mkdir(join(root, 'motion'));
    const localSource = join(root, 'motion', 'scenes.tsx');
    await writeFile(localSource, 'export default { Reveal: () => null };');

    await recordReview(root, id, 'concept', 'user: approved the two-scene story');
    await delegateReviews(root, 'Please review the remaining stages and deliver it.');
    const cut = await loadProject(root, id);
    const key = await checkStage(root, cut, 'sample');
    const sample = join(root, 'exports', id, 'sample');
    const video = join(sample, 'video.mp4');
    const proof = join(sample, 'proof', 'video.mp4');
    const otherProof = join(sample, 'proof-2', 'video.mp4');
    await mkdir(join(sample, 'proof'), { recursive: true });
    await writeFile(video, 'opening sample');
    await saveJson(video + '.json', { key, video: await renderedVideoKey(video) });
    await assert.rejects(recordReview(root, id, 'sample', 'editor: reviewed the opening and reveal'), /ENOENT/);
    await writeFile(proof, 'later proof');
    await assert.rejects(recordReview(root, id, 'sample', 'editor: reviewed the opening and reveal'), /ENOENT/);
    await mkdir(join(sample, 'proof-2'), { recursive: true });
    await writeFile(otherProof, 'interaction proof');
    await saveJson(video + '.json', { key, video: await renderedVideoKey(video, 2) });
    await assert.rejects(recordReview(root, id, 'sample', 'user: approved the opening and reveal'), /editor:/);
    await recordReview(root, id, 'sample', 'editor: reviewed the opening and reveal');
    assert.deepEqual((await productionStatus(root, id)).approved, ['concept', 'sample']);
    await writeFile(proof, 'replaced later proof');
    await assert.rejects(checkStage(root, cut, 'draft'), /sample/);
    await writeFile(proof, 'later proof');
    await writeFile(otherProof, 'another interaction proof');
    await assert.rejects(checkStage(root, cut, 'draft'), /sample/);
    await writeFile(otherProof, 'interaction proof');
    await rejectReview(root, id, 'sample', 'user: the real interaction starts too late');
    await assert.rejects(checkStage(root, cut, 'draft'), /sample was rejected/);
    await assert.rejects(recordReview(root, id, 'sample', 'editor: checked the same frames again'), /user rejected/);
    await writeFile(localSource, 'export default { Reveal: () => "changed" };');
    await assert.rejects(checkStage(root, cut, 'draft'), /sample/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('map camera stops require a source, chronological poses and normalized coordinates', () => {
  const tour = {
    id: 'map', kind: 'map' as const, title: 'الخريطة', startMs: 0, endMs: 5200,
    asset: 'map-asset', source: 'المصدر', legend: 'مفتاح الخريطة',
    tour: [
      { x: 0.5, y: 0.5, zoom: 1, atMs: 0 },
      { x: 0.39, y: 0.28, zoom: 2.25, label: 'نقطة', atMs: 1800 },
      { x: 0.5, y: 0.5, zoom: 1, atMs: 4200 },
    ],
  };
  const valid = (changes: object) => storyboardSchema.safeParse({ scenes: [{ ...tour, ...changes }] }).success;
  assert.ok(valid({ trace: true }));
  assert.ok(!valid({ source: undefined }));
  assert.ok(!valid({ tour: tour.tour.slice().reverse() }));
  assert.ok(!valid({ tour: tour.tour.map(stop => ({ ...stop, x: 1.4 })) }));
  assert.ok(!valid({ tour: undefined, trace: true }));
});

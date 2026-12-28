import { z } from 'zod';
import siteThemes from '../../resources/data/themes.json' with { type: 'json' };
import { placements, sizes, stories } from './catalog.ts';
import { sfxName } from './sfx.ts';

const keys = <T extends string>(items: Record<T, unknown>) => Object.keys(items) as T[];
const text = z.string().trim().min(1);
const short = text.max(140);
const time = z.number().int().min(0).max(3_600_000);
const localFile = text.refine(
  (value) =>
    /^(?:[\p{L}\p{N}_. -]+\/)*[\p{L}\p{N}_. -]+$/u.test(value) &&
    !value.split('/').some((part) => part === '.' || part === '..'),
  'Use a project-relative file path',
);
const assetId = z.string().regex(/^[a-z0-9][a-z0-9-]*$/);
export const openingSampleMs = 5000;

export const briefSchema = z
  .strictObject({
    title: short,
    story: z.enum(keys(stories)),
    audience: short,
    objective: text,
    language: z.enum(['ar', 'en']).default('ar'),
    subject: short,
    placements: z
      .array(
        z.strictObject({
          id: z.enum(keys(placements)),
          distribution: z.enum(['organic', 'paid', 'internal']),
          dimensions: z
            .tuple([
              z.number().int().min(320).max(7680).multipleOf(2),
              z.number().int().min(320).max(7680).multipleOf(2),
            ])
            .optional(),
          format: z.enum(keys(sizes)).optional(),
          safeArea: z
            .tuple([
              z.number().min(0).max(42),
              z.number().min(0).max(42),
              z.number().min(0).max(42),
              z.number().min(0).max(42),
            ])
            .optional(),
          overlayReview: short.optional(),
        }),
      )
      .min(1),
    diagnosis: z.record(z.string(), text).default({}),
    fullProductionRequest: text.optional(),
    silenceReason: text.optional(),
    voice: z.enum(['none', 'provided', 'record', 'attachment']),
    creativeDirection: z.enum(['delegated', 'review']).default('review'),
    theme: z.enum(['nili', 'nili-night', 'obsidian', 'paper', 'emerald', 'copper']).default('nili-night'),
    fps: z.union([z.literal(30), z.literal(60)]).default(60),
    motionBlur: z.boolean().default(false),
    loudnessTarget: z.number().min(-24).max(-10).default(-14),
    cta: short.optional(),
    evidence: z.array(text).default([]),
    limitations: z.array(text).default([]),
  })
  .superRefine((brief, ctx) => {
    const ids = brief.placements.map((placement) => placement.id);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: 'custom', path: ['placements'], message: 'Use each placement ID once per cut.' });
    }
    for (const [i, p] of brief.placements.entries()) {
      if (p.dimensions && p.format) {
        ctx.addIssue({
          code: 'custom',
          path: ['placements', i],
          message: 'Choose explicit dimensions or a format preset.',
        });
      }
    }
    if (brief.story === 'marketing' && !brief.cta) {
      ctx.addIssue({ code: 'custom', path: ['cta'], message: 'Marketing needs one call to action.' });
    }
    if (brief.story === 'science' && (!brief.evidence.length || !brief.limitations.length)) {
      ctx.addIssue({
        code: 'custom',
        path: ['evidence'],
        message: 'A science cut must state its sources and limitations.',
      });
    }
  });

export const cueSchema = z
  .strictObject({
    text,
    startMs: time,
    endMs: time,
    confidence: z.number().min(0).max(1).nullable().optional(),
    words: z.array(z.strictObject({ text, startMs: time, endMs: time })).optional(),
  })
  .refine((cue) => cue.endMs > cue.startMs, 'Caption end must follow its start')
  .refine(
    (cue) =>
      !cue.words ||
      cue.words.every(
        (word, i) =>
          word.startMs >= (cue.words?.[i - 1]?.endMs ?? cue.startMs) &&
          word.endMs <= cue.endMs &&
          word.endMs > word.startMs,
      ),
    'Words must be ordered and contained in their caption',
  );

const point = z.strictObject({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), atMs: time });

const coordinate = z.number().min(-5000).max(5000);
const vectorPath = z.string().max(16000).regex(/^\s*[Mm][MmZzLlHhVvCcSsQqTtAa0-9., +eE-]+$/);
const extent = z.number().positive().max(5000);
const poseValues = z.strictObject({
  x: coordinate,
  y: coordinate,
  scale: z.number().min(0).max(20).default(1),
  rotate: z.number().min(-3600).max(3600).default(0),
  opacity: z.number().min(0).max(1).default(1),
  draw: z.number().min(0).max(1).default(1),
  blur: z.number().min(0).max(64).default(0),
  path: vectorPath.optional(),
  progress: z.number().min(0).max(1).optional(),
  reveal: z.number().min(0).max(1).optional(),
  ease: z.enum(['linear', 'out', 'smooth', 'spring']).default('smooth'),
});
const pose = z.strictObject({ atMs: time, ...poseValues.shape });

const vector = z
  .strictObject({
    id: assetId.optional(),
    carryMs: time.min(1).optional(),
    finish: z.enum(['frost', 'foil', 'ink', 'neon']).optional(),
    guard: z.enum(['overlay', 'copy']).optional(),
    glow: z.boolean().default(false),
    path: vectorPath.optional(),
    label: short.optional(),
    image: z.strictObject({ asset: assetId, width: extent, height: extent }).optional(),
    travel: z.strictObject({ path: vectorPath, align: z.boolean().default(false) }).optional(),
    mask: z.strictObject({ x: coordinate, y: coordinate, width: extent, height: extent,
      from: z.enum(['left', 'right', 'top', 'bottom']), }).optional(),
    icon: z.enum(['pin', 'message', 'search', 'check', 'orbit', 'document', 'arrow', 'spark']).optional(),
    color: z
      .enum(['foreground', 'background', 'primary', 'card', 'accent', 'muted-foreground'])
      .default('foreground'),
    fill: z.boolean().default(false),
    weight: z.number().min(0).max(100).default(8),
    fontSize: z.number().min(12).max(300).default(72),
    frames: z.array(pose).max(100).default([]),
  })
  .refine((v) => [v.label, v.icon, v.path, v.image].filter(Boolean).length === 1, 'Choose a path, label, icon or image');

const styleFrame = z.strictObject({ atMs: time, layers: z.record(assetId, poseValues) });
const cueRef = z.strictObject({ cue: assetId, offsetMs: z.number().int().min(-3_600_000).max(3_600_000).default(0) });
const fields = z.record(z.string(), z.unknown());

function resolveSceneCues(value: unknown, ctx: z.RefinementCtx) {
  const parsed = fields.safeParse(value);
  if (!parsed.success) return value;
  const scene = parsed.data;
  const cues = z.record(assetId, time).safeParse(scene.cues).data;
  const timed = (item: unknown, path: (string | number)[]) => {
    const entry = fields.safeParse(item).data;
    if (!entry?.atMs || typeof entry.atMs !== 'object') return item;
    const ref = cueRef.safeParse(entry.atMs).data;
    if (!ref || !cues || !Object.hasOwn(cues, ref.cue)) {
      ctx.addIssue({ code: 'custom', path: [...path, 'atMs'], message: 'Reference a declared scene cue and optional offsetMs.' });
      return item;
    }
    return { ...entry, atMs: cues[ref.cue] + ref.offsetMs };
  };
  for (const key of ['styleFrames', 'accents'] as const) {
    const entries = scene[key];
    if (Array.isArray(entries)) scene[key] = entries.map((item, index) => timed(item, [key, index]));
  }
  if (scene.focus) scene.focus = timed(scene.focus, ['focus']);
  if (Array.isArray(scene.artwork)) {
    scene.artwork = scene.artwork.map((item, index) => {
      const layer = fields.safeParse(item).data;
      if (!layer || !Array.isArray(layer.frames)) return item;
      return { ...layer, frames: layer.frames.map((frame, i) => timed(frame, ['artwork', index, 'frames', i])) };
    });
  }
  return scene;
}

const resolvedSceneSchema = z
  .strictObject({
    id: assetId,
    kind: z.enum([
      'hook',
      'logo-reveal',
      'device',
      'device3d',
      'screen',
      'concept',
      'map',
      'chart',
      'source',
      'outro',
      'illustration',
      'lottie',
      'composition',
    ]),
    title: short,
    component: z.string().regex(/^[A-Za-z][A-Za-z0-9_-]*$/).optional(),
    props: z.record(z.string(), z.unknown()).optional(),
    deviceModel: z.enum(['laptop', 'phone', 'glass-card']).optional(),
    revealVariant: z.enum(['blur-word', 'weight-morph', 'mask-rise', 'ink-highlight', 'slot-roll']).optional(),
    highlightWord: short.optional(),
    slotWords: z.array(short).min(2).max(12).optional(),
    artwork: z.array(vector).min(1).max(120).optional(),
    styleFrames: z.array(styleFrame).min(2).max(32).optional(),
    cues: z.record(assetId, time).optional(),
    lines: z.array(short).min(2).max(4).optional(),
    note: text.max(440).optional(),
    outroUrl: short.optional(),
    onScreenCopy: z.array(z.strictObject({ text: short, startMs: time, endMs: time })).max(12).optional(),
    startMs: time,
    endMs: time,
    asset: assetId.optional(),
    interactionProof: z.array(assetId).min(2).max(12).optional(),
    plate: assetId.optional(),
    data: z.array(z.strictObject({ label: short, value: z.number().nonnegative().nullable() })).min(1).max(6).optional(),
    unit: short.optional(),
    source: short.optional(),
    legend: short.optional(),
    legendItems: z.array(z.strictObject({ label: short, color: z.string().regex(/^#[0-9a-f]{6}$/i) })).max(16).optional(),
    scaleMax: z.number().positive().optional(),
    tour: z.array(point.extend({ zoom: z.number().min(1).max(5), label: short.optional() })).min(2).max(48).optional(),
    trace: z.boolean().optional(),
    focus: point.extend({ zoom: z.number().min(1).max(3) }).optional(),
    focusCheckpoint: z.strictObject({ id: assetId, zoom: z.number().min(1).max(3) }).optional(),
    mediaInMs: time.default(0),
    artDirection: z.enum(['studio', 'atlas', 'paper', 'glass', 'obsidian', 'aurora']).optional(),
    treatment: z.enum(['headline', 'spotlight']).optional(),
    motionBlur: z.boolean().optional(),
    accents: z
      .array(
        z.strictObject({
          atMs: time,
          sound: sfxName,
          gain: z.number().positive().max(1).default(0.65),
        }),
      )
      .max(24)
      .default([]),
    transition: z
      .enum(['cut', 'fade', 'slide', 'scale', 'iris', 'shutter', 'diagonal', 'push', 'whip', 'zoom-through', 'blur-swap'])
      .default('fade'),
    sfx: sfxName.optional(),
  })
  .superRefine((scene, ctx) => {
    const check = (condition: unknown, path: string, message: string) => {
      if (!condition) ctx.addIssue({ code: 'custom', path: [path], message });
    };
    check(scene.endMs > scene.startMs, 'endMs', 'End must follow start');
    const duration = scene.endMs - scene.startMs;
    check(Object.values(scene.cues ?? {}).every((atMs) => atMs <= duration), 'cues', 'Place cues within this scene');
    if (scene.outroUrl) check(scene.kind === 'outro', 'outroUrl', 'Set outroUrl on the official outro scene');
    if (scene.interactionProof) {
      check(scene.asset && new Set(scene.interactionProof).size === scene.interactionProof.length,
        'interactionProof', 'Choose a capture asset and distinct checkpoint IDs');
    }
    for (const copy of scene.onScreenCopy ?? []) {
      check(copy.endMs > copy.startMs && copy.endMs <= scene.endMs - scene.startMs,
        'onScreenCopy', 'Record each editorial line’s fully readable interval within the scene');
    }
    if (['device', 'screen', 'map', 'lottie'].includes(scene.kind)) {
      check(scene.asset, 'asset', 'This scene needs a media asset');
    }
    if (scene.kind === 'composition') {
      check(scene.component, 'component', 'Custom composition scenes require a registered component name');
    }
    if (scene.kind === 'map') {
      check(scene.source && scene.legend, 'source', 'Maps need attribution and a legend or layer description');
    }
    if (scene.kind === 'chart') {
      check(scene.data && scene.source && scene.unit && scene.scaleMax, 'data', 'Charts need data, units, a source and an explicit scale');
      check(
        scene.data?.every(({ value }) => value === null || value <= (scene.scaleMax ?? 0)),
        'scaleMax',
        'Chart values must fit the scale',
      );
    }
    check((scene.kind === 'illustration') === Boolean(scene.artwork), 'artwork', 'Illustrations require original vector layers');
    check(!scene.styleFrames || scene.artwork, 'styleFrames', 'Style frames require illustration layers');
    if (scene.artwork) {
      check(!scene.asset && !scene.plate && !scene.treatment && !scene.lines && !scene.note, 'artwork', 'Use vector labels and layers in illustration scenes');
      const ids = scene.artwork.flatMap(({ id }) => id ? [id] : []);
      check(ids.length === new Set(ids).size, 'artwork', 'Layer IDs must be unique within a scene');
      const styleIds = new Set<string>();
      for (const [i, frame] of (scene.styleFrames ?? []).entries()) {
        check(frame.atMs <= duration && (!i || frame.atMs > scene.styleFrames![i - 1].atMs), 'styleFrames', 'Order style frames within the scene');
        const layerIds = Object.keys(frame.layers);
        check(layerIds.length && layerIds.every(id => ids.includes(id)), 'styleFrames', 'Name existing layer IDs in each style frame');
        for (const id of layerIds) styleIds.add(id);
      }
      for (const layer of scene.artwork) {
        const fromStyle = layer.id ? styleIds.has(layer.id) : false;
        check(Boolean(layer.frames.length) !== fromStyle, 'artwork', 'Define each layer through its own frames or through style frames');
        check(!layer.carryMs || (layer.id && layer.carryMs < duration && scene.transition === 'cut'), 'artwork', 'A carried layer needs an ID, a direct cut and time to settle');
        const styledPoses = layer.id ? (scene.styleFrames ?? []).flatMap(({ layers }) => Object.hasOwn(layers, layer.id!) ? [layers[layer.id!]] : []) : [];
        check([...layer.frames, ...styledPoses].every(p => !p.path || layer.path), 'artwork', 'Path morphs require an SVG path layer');
        if (layer.carryMs) {
          const first = layer.frames[0]?.atMs ?? scene.styleFrames?.find(({ layers }) => Object.hasOwn(layers, layer.id!))?.atMs;
          check(first === 0, 'artwork', 'Start the destination pose of a carried layer at zero');
        }
        check(
          layer.frames.every((f, i) => f.atMs <= duration && (!i || f.atMs > layer.frames[i - 1].atMs)),
          'artwork',
          'Order poses within the scene',
        );
      }
    }
    if (scene.treatment === 'headline') {
      check(scene.lines && !scene.asset, 'lines', 'Headline needs short lines and no screenshot');
    }
    if (scene.treatment === 'spotlight') {
      check(scene.asset && (scene.focus || scene.focusCheckpoint), 'focus', 'Spotlight needs a capture and focus point');
    }
    if (scene.focusCheckpoint) check(scene.asset && !scene.focus && ['screen', 'device'].includes(scene.kind),
      'focusCheckpoint', 'Use a capture checkpoint instead of a manual focus point on a product scene');
    for (const accent of scene.accents) {
      check(accent.atMs < scene.endMs - scene.startMs, 'accents', 'Sound outside scene');
    }
    if (scene.tour) {
      check(scene.kind === 'map' && !scene.focus && !scene.treatment, 'tour', 'Use a dedicated map without competing focus');
      check(
        scene.tour.every((p, i) => p.atMs < scene.endMs - scene.startMs && (i === 0 ? p.atMs === 0 : p.atMs > scene.tour![i - 1].atMs)),
        'tour',
        'Start tours at zero and order stops within the shot',
      );
    }
    if (scene.trace) check(scene.tour, 'trace', 'Trace needs map stops');
    if (scene.focus) check(scene.focus.atMs < scene.endMs - scene.startMs, 'focus', 'Focus must begin within the scene');
  });

export const sceneSchema = z.preprocess(resolveSceneCues, resolvedSceneSchema);

export type VectorLayer = z.infer<typeof vector>;
export type VectorPose = z.infer<typeof pose>;

const proofRange = z.strictObject({ startMs: time, endMs: time, reason: short });
export type ProofRange = z.infer<typeof proofRange>;
export function sampleProofRanges(proof?: ProofRange | ProofRange[]) {
  return Array.isArray(proof) ? proof : proof ? [proof] : [];
}

export const storyboardSchema = z
  .strictObject({
    approved: z.boolean().default(false),
    scenes: z.array(sceneSchema).min(1),
    sampleProof: z.union([proofRange, z.array(proofRange).min(1).max(4)]).optional(),
    captions: z.array(cueSchema).default([]),
    audio: z
      .array(
        z.strictObject({
          asset: assetId,
          role: z.enum(['voice', 'music', 'sfx', 'ambience']),
          startMs: time,
          endMs: time,
          trimMs: time.default(0),
          gain: z.number().min(0).max(1).default(1),
          fadeMs: time.default(0),
        }),
      )
      .default([]),
  })
  .superRefine((board, ctx) => {
    const duration = board.scenes.at(-1)?.endMs ?? 0;
    const proofs = sampleProofRanges(board.sampleProof);
    for (const [i, proof] of proofs.entries()) {
      if (proof.endMs <= openingSampleMs || proof.endMs > duration ||
          proof.endMs - proof.startMs < 500 || proof.endMs - proof.startMs > openingSampleMs) {
        ctx.addIssue({ code: 'custom', path: ['sampleProof', i], message: 'Choose a 0.5–5 second range inside the cut that shows material after the opening sample.' });
      }
      if (i > 0 && proof.startMs < proofs[i - 1].endMs) {
        ctx.addIssue({ code: 'custom', path: ['sampleProof', i], message: 'Keep proof ranges ordered and non-overlapping.' });
      }
    }
    const ids = new Set<string>();
    board.scenes.forEach((scene, i) => {
      if (scene.startMs !== (board.scenes[i - 1]?.endMs ?? 0)) {
        ctx.addIssue({
          code: 'custom',
          path: ['scenes', i, 'startMs'],
          message: 'Scenes must be contiguous and ordered from zero.',
        });
      }
      if (ids.has(scene.id)) {
        ctx.addIssue({ code: 'custom', path: ['scenes', i, 'id'], message: 'Scene IDs must be unique.' });
      }
      for (const [layerIndex, layer] of (scene.artwork ?? []).entries()) {
        if (!layer.carryMs) continue;
        const prior = board.scenes[i - 1]?.artwork?.find(item => item.id === layer.id);
        if (!prior || prior.label !== layer.label || prior.icon !== layer.icon || JSON.stringify(prior.image) !== JSON.stringify(layer.image)) {
          ctx.addIssue({ code: 'custom', path: ['scenes', i, 'artwork', layerIndex, 'carryMs'],
            message: 'Carry the same named layer from the preceding illustration. SVG paths may morph; labels, icons and image geometry must match.' });
        }
      }
      ids.add(scene.id);
    });
    for (const [i, cue] of board.captions.entries()) {
      if (cue.endMs > duration || cue.startMs < (board.captions[i - 1]?.endMs ?? 0)) {
        ctx.addIssue({
          code: 'custom',
          path: ['captions', i],
          message: 'Caption lines must be ordered, non-overlapping, and inside the cut.',
        });
      }
    }
    for (const [i, track] of board.audio.entries()) {
      if (track.endMs <= track.startMs || track.endMs > duration) {
        ctx.addIssue({ code: 'custom', path: ['audio', i], message: 'Audio track must fit the cut.' });
      }
    }
  });

export const assetSchema = z.strictObject({
  file: localFile,
  kind: z.enum(['image', 'video', 'audio', 'lottie']),
  status: z.enum(['review', 'cleared']),
  source: text,
  license: text.optional(),
  attribution: text.optional(),
  usage: z.array(z.enum(['internal', 'organic', 'paid', 'redistribute'])).default([]),
  events: localFile.optional(),
});
export const assetsSchema = z.record(assetId, assetSchema);

const target = z
  .strictObject({
    role: z
      .enum(['button', 'link', 'tab', 'textbox', 'heading', 'combobox', 'checkbox', 'option', 'slider', 'menuitem', 'progressbar', 'region', 'group'])
      .optional(),
    name: short.optional(),
    testId: short.optional(),
  })
  .refine((value) => value.testId || (value.role && value.name), 'Use a test ID or a semantic role and its accessible name');

export const captureThemes = new Map(siteThemes.themes.map((theme) => [theme.id, theme]));
const fraction = z.number().min(0).max(1);
const captureState = z.strictObject({
  name: z.string().regex(/^(?:aria|data)-[a-z0-9-]+$/),
  value: z.string().max(150).regex(/^[^\r\n]*$/),
  not: z.literal(true).optional(),
});

export const captureSchema = z.strictObject({
  url: z.url({ protocol: /^https?$/ }),
  mode: z.enum(['desktop', 'mobile']).default('desktop'),
  width: z.number().int().min(320).max(3840),
  height: z.number().int().min(320).max(3840),
  dpr: z.number().min(1).max(3).default(1),
  fps: z.union([z.literal(30), z.literal(60)]).default(30),
  theme: z.enum(siteThemes.themes.map(({ id }) => id)).default('nili'),
  ready: target,
  media: z.enum(['image', 'video', 'both']).default('both'),
  hideSiteOverlays: z.boolean().default(true),
  settleMs: time.max(5000).default(400),
  mapReady: target.optional(),
  mapTileHints: z.array(short).max(12).optional(),
  actions: z
    .array(
      z.discriminatedUnion('type', [
        z.strictObject({ type: z.literal('click'), target }),
        z.strictObject({ type: z.literal('hover'), target }),
        z.strictObject({ type: z.literal('fill'), target, value: z.string().max(300) }),
        z.strictObject({ type: z.literal('key'), target, key: z.string().regex(/^[A-Za-z0-9+_-]{1,35}$/) }),
        z.strictObject({ type: z.literal('scroll'), target, deltaY: z.number().int().min(-4000).max(4000).optional() }),
        z.strictObject({ type: z.literal('drag'), target, fromX: fraction.default(0.5), toX: fraction, durationMs: time.min(150).max(3000).default(650) }),
        z.strictObject({ type: z.literal('expect'), target, state: captureState.optional(), checkpoint: assetId.optional(), snapshot: z.literal(true).optional() }),
        z.strictObject({ type: z.literal('hold'), ms: time.max(15_000) }),
      ]),
    )
    .max(80)
    .default([]),
}).superRefine(({ actions, mode }, ctx) => {
  const checkpoints = new Set<string>();
  for (const [i, action] of actions.entries()) {
    if (mode === 'mobile' && action.type === 'drag') {
      ctx.addIssue({ code: 'custom', path: ['actions', i], message: 'Use a desktop recipe for mouse drag actions.' });
    }
    if (action.type === 'expect' && action.snapshot && !action.checkpoint) {
      ctx.addIssue({ code: 'custom', path: ['actions', i, 'snapshot'], message: 'Name the checkpoint for this snapshot.' });
    }
    if (action.type === 'expect' && action.checkpoint) {
      if (checkpoints.has(action.checkpoint)) {
        ctx.addIssue({ code: 'custom', path: ['actions', i, 'checkpoint'], message: 'Use a unique checkpoint name in the take.' });
      }
      checkpoints.add(action.checkpoint);
    }
  }
});

export const eventsSchema = z.strictObject({
  width: z.number().positive(),
  height: z.number().positive(),
  theme: z.string().optional(),
  events: z.array(
    point.extend({
      type: z.enum(['move', 'click', 'key', 'touch']),
      key: short.optional(),
      hand: z.boolean().optional(),
    }),
  ),
  checkpoints: z.array(z.strictObject({
    id: assetId, atMs: time, target, state: captureState.optional(), actualValue: z.string().optional(),
    bounds: z.strictObject({ x: fraction, y: fraction, width: fraction.positive(), height: fraction.positive() })
      .refine(({ x, y, width, height }) => x + width <= 1.000001 && y + height <= 1.000001, 'Keep checkpoint bounds inside the viewport').optional(),
    text: z.string().max(1500).optional(),
    snapshot: z.string().regex(/^[a-z0-9-]+\.png$/).optional(),
  })).optional(),
});

export type Brief = z.infer<typeof briefSchema>;
export type Scene = z.infer<typeof sceneSchema>;
export type Storyboard = z.infer<typeof storyboardSchema>;
export type Asset = z.infer<typeof assetSchema>;
export type Assets = z.infer<typeof assetsSchema>;
export type Capture = z.infer<typeof captureSchema>;
export type Cue = z.infer<typeof cueSchema>;
export type Interaction = z.infer<typeof eventsSchema>['events'][number];

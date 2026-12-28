import { z } from 'zod';

const revision = '92780e7ab0cdfb557497a988089c47f46e8c7412';
const base = `https://raw.githubusercontent.com/wyzowl/sfx-kit/${revision}/`;
export const sfxSource = `https://github.com/wyzowl/sfx-kit/tree/${revision}`;
export const sfxLicense = 'CC0-1.0';

const cue = (file: string, durationMs: number, syncMs: number) => ({
  file,
  src: base + file,
  durationMs,
  syncMs,
});

export const sfxCatalogUrl = base + 'sounds.json';

export type SfxCue = ReturnType<typeof cue>;

// Existing storyboard cue names resolve to selections from the pinned Wyzowl catalog.
const whooshSoft = cue('sounds/whooshes/whoosh-fast-soft.wav', 250, 99);
const whooshDrift = cue('sounds/whooshes/whoosh-medium-soft.wav', 543, 229);
export const studioSounds = {
  click: [
    cue('sounds/interface/click-mouse-soft.wav', 99, 9),
    cue('sounds/interface/click-button-medium.wav', 17, 9),
    cue('sounds/interface/click-tap-soft.wav', 16, 9),
  ],
  key: [
    cue('sounds/keyboard/keyboard-letter-soft.wav', 89, 9),
    cue('sounds/keyboard/keyboard-space-soft.wav', 116, 9),
    cue('sounds/keyboard/keyboard-letter-medium.wav', 83, 9),
  ],
  sweep: [cue('sounds/swishes-and-zips/swish-soft.wav', 223, 85)],
  confirm: [cue('sounds/notifications/notification-success-soft.wav', 530, 0)],
  impact: [cue('sounds/impacts/impact-light-soft.wav', 166, 12)],
  air: [whooshSoft],
  felt: [cue('sounds/foley/foley-fabric-touch.wav', 265, 22)],
  glass: [cue('sounds/foley/foley-glass-touch.wav', 470, 11)],
  fold: [cue('sounds/everyday-props/props-page-turn.wav', 540, 0)],
  drift: [whooshDrift],
  focus: [cue('sounds/interface/click-hover-soft.wav', 14, 7)],
  latch: [cue('sounds/mechanical/mechanical-latch-light.wav', 112, 52)],
  ripple: [cue('sounds/shimmers/shimmer-short-soft.wav', 478, 12)],
  paper: [cue('sounds/foley/foley-paper-slide.wav', 492, 6)],
  whoosh: [whooshSoft, cue('sounds/whooshes/whoosh-fast-medium.wav', 252, 96), whooshDrift],
  whip: [cue('sounds/swishes-and-zips/swish-medium.wav', 201, 76)],
  pop: [
    cue('sounds/pops/pop-small-in.wav', 40, 10),
    cue('sounds/pops/pop-small-bubble.wav', 81, 10),
    cue('sounds/pops/pop-small-out.wav', 51, 11),
  ],
  riser: [cue('sounds/risers-and-fallers/riser-1s-soft.wav', 1190, 982)],
  shutter: [cue('sounds/mechanical/mechanical-shutter-light.wav', 110, 10)],
} as const;

type StudioSoundName = keyof typeof studioSounds;
const wyzowlId = z.string().max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const catalogSound = z.templateLiteral(['wyzowl:', wyzowlId]);
export const sfxName = z.union([
  z.enum(Object.keys(studioSounds) as StudioSoundName[]),
  catalogSound,
]);
export type SfxName = z.infer<typeof sfxName>;

function isCatalogSound(name: SfxName): name is z.infer<typeof catalogSound> {
  return name.startsWith('wyzowl:');
}

const catalogSchema = z.object({
  license: z.literal(sfxLicense),
  sounds: z.array(z.object({
    id: wyzowlId,
    file: z.string().regex(/^sounds\/[a-z0-9-]+\/[a-z0-9-]+\.wav$/),
    duration: z.number().positive(),
    sync: z.object({ at: z.number().nonnegative() }),
  })),
});

export async function resolveSfx(
  names: SfxName[],
  loadCatalog?: () => Promise<unknown>,
) {
  const requested = new Set(names.filter(isCatalogSound));
  const selected = new Map<z.infer<typeof catalogSound>, SfxCue>();
  if (requested.size > 0) {
    const rawCatalog = loadCatalog
      ? await loadCatalog()
      : await (async () => {
          const response = await fetch(sfxCatalogUrl, { signal: AbortSignal.timeout(10000) });
          if (!response.ok) throw new Error(`Wyzowl catalog request failed (HTTP ${response.status}).`);
          return response.json();
        })();
    const catalog = catalogSchema.parse(rawCatalog);
    for (const sound of catalog.sounds) {
      const name = `wyzowl:${sound.id}` as const;
      if (requested.has(name)) {
        selected.set(name, cue(sound.file, Math.round(sound.duration * 1000), Math.round(sound.sync.at * 1000)));
      }
    }
    const missing = [...requested].filter((name) => !selected.has(name));
    if (missing.length) throw new Error(`Unknown Wyzowl sound: ${missing.join(', ')}.`);
  }

  return (name: SfxName): SfxCue => {
    if (isCatalogSound(name)) {
      const sound = selected.get(name);
      if (!sound) throw new Error(`Unknown Wyzowl sound: ${name}.`);
      return sound;
    }
    return studioSounds[name][0];
  };
}

export type AudioWindow = { startMs: number; endMs: number };

export function mixSfxVolume(volume: number, cue: AudioWindow, foreground: readonly AudioWindow[]) {
  const overlapsForeground = foreground.some(({ startMs, endMs }) => startMs < cue.endMs && endMs > cue.startMs);
  return volume * (overlapsForeground ? 0.8 : 0.9);
}

export function placeSfx(sound: SfxCue, eventMs: number, cutoffMs: number) {
  const start = eventMs - sound.syncMs;
  const startMs = Math.max(0, start);
  return {
    startMs,
    endMs: Math.min(cutoffMs, start + sound.durationMs),
    trimMs: startMs - start,
  };
}

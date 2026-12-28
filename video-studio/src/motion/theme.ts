import { useEffect, useState } from 'react';
import { continueRender, delayRender, staticFile } from 'remotion';

export type ThemeName = 'nili' | 'nili-night' | 'obsidian' | 'paper' | 'emerald' | 'copper';

export interface StudioPalette {
  name: ThemeName;
  isDark: boolean;
  background: string;
  backgroundAlt: string;
  foreground: string;
  primary: string;
  primarySoft: string;
  card: string;
  cardBorder: string;
  accent: string;
  muted: string;
  glow: string;
  logoFile: string;
}

export const PALETTES: Record<ThemeName, StudioPalette> = {
  'nili-night': {
    name: 'nili-night',
    isDark: true,
    background: 'hsl(231 46% 9%)',
    backgroundAlt: 'hsl(232 44% 14%)',
    foreground: 'hsl(225 40% 96%)',
    primary: 'hsl(232 72% 66%)',
    primarySoft: 'hsla(232, 72%, 66%, 0.18)',
    card: 'hsla(232, 38%, 15%, 0.78)',
    cardBorder: 'hsla(232, 60%, 72%, 0.24)',
    accent: 'hsl(198 85% 62%)',
    muted: 'hsl(227 22% 72%)',
    glow: 'hsla(232, 85%, 64%, 0.34)',
    logoFile: 'brand/logo-dark.svg',
  },
  nili: {
    name: 'nili',
    isDark: false,
    background: 'hsl(228 45% 97%)',
    backgroundAlt: 'hsl(229 40% 93%)',
    foreground: 'hsl(232 48% 14%)',
    primary: 'hsl(232 52% 42%)',
    primarySoft: 'hsla(232, 52%, 42%, 0.12)',
    card: 'hsla(0, 0%, 100%, 0.88)',
    cardBorder: 'hsla(232, 38%, 42%, 0.16)',
    accent: 'hsl(204 82% 46%)',
    muted: 'hsl(230 18% 42%)',
    glow: 'hsla(232, 65%, 52%, 0.22)',
    logoFile: 'brand/logo-light.svg',
  },
  obsidian: {
    name: 'obsidian',
    isDark: true,
    background: 'hsl(240 16% 6%)',
    backgroundAlt: 'hsl(240 14% 11%)',
    foreground: 'hsl(0 0% 97%)',
    primary: 'hsl(232 82% 68%)',
    primarySoft: 'hsla(232, 82%, 68%, 0.16)',
    card: 'hsla(240, 14%, 13%, 0.82)',
    cardBorder: 'hsla(0, 0%, 100%, 0.12)',
    accent: 'hsl(38 92% 62%)',
    muted: 'hsl(240 8% 66%)',
    glow: 'hsla(232, 90%, 66%, 0.28)',
    logoFile: 'brand/logo-dark.svg',
  },
  paper: {
    name: 'paper',
    isDark: false,
    background: 'hsl(40 32% 95%)',
    backgroundAlt: 'hsl(38 24% 90%)',
    foreground: 'hsl(232 38% 15%)',
    primary: 'hsl(232 54% 40%)',
    primarySoft: 'hsla(232, 54%, 40%, 0.11)',
    card: 'hsla(42, 40%, 98%, 0.92)',
    cardBorder: 'hsla(232, 30%, 25%, 0.14)',
    accent: 'hsl(16 78% 52%)',
    muted: 'hsl(232 16% 42%)',
    glow: 'hsla(232, 55%, 45%, 0.16)',
    logoFile: 'brand/logo-light.svg',
  },
  emerald: {
    name: 'emerald',
    isDark: true,
    background: 'hsl(168 38% 7%)',
    backgroundAlt: 'hsl(168 34% 12%)',
    foreground: 'hsl(160 30% 95%)',
    primary: 'hsl(162 66% 52%)',
    primarySoft: 'hsla(162, 66%, 52%, 0.16)',
    card: 'hsla(168, 30%, 13%, 0.82)',
    cardBorder: 'hsla(162, 55%, 56%, 0.22)',
    accent: 'hsl(42 90% 62%)',
    muted: 'hsl(165 18% 68%)',
    glow: 'hsla(162, 78%, 48%, 0.28)',
    logoFile: 'brand/logo-dark.svg',
  },
  copper: {
    name: 'copper',
    isDark: true,
    background: 'hsl(22 24% 8%)',
    backgroundAlt: 'hsl(24 22% 13%)',
    foreground: 'hsl(34 38% 95%)',
    primary: 'hsl(26 84% 60%)',
    primarySoft: 'hsla(26, 84%, 60%, 0.16)',
    card: 'hsla(24, 22%, 14%, 0.84)',
    cardBorder: 'hsla(30, 64%, 66%, 0.22)',
    accent: 'hsl(232 76% 68%)',
    muted: 'hsl(28 16% 68%)',
    glow: 'hsla(26, 88%, 58%, 0.26)',
    logoFile: 'brand/logo-dark.svg',
  },
};

export function resolvePalette(theme?: string, overrides?: Partial<StudioPalette>): StudioPalette {
  const base = PALETTES[(theme as ThemeName) ?? 'nili-night'] ?? PALETTES['nili-night'];
  return overrides ? { ...base, ...overrides } : base;
}

export const FONT_DISPLAY = '"Beiruti", "IBM Plex Sans Arabic", sans-serif';
export const FONT_BODY = '"IBM Plex Sans Arabic", "Beiruti", sans-serif';
export const FONT_MONO = '"IBM Plex Sans Arabic", ui-monospace, SFMono-Regular, monospace';

const FONT_SPECS: Array<{ family: string; file: string; weight: string }> = [
  { family: 'Beiruti', file: 'brand/beiruti.woff2', weight: '200 900' },
  { family: 'Beiruti', file: 'brand/beiruti-ext.woff2', weight: '200 900' },
  { family: 'IBM Plex Sans Arabic', file: 'brand/plex.woff2', weight: '400' },
  { family: 'IBM Plex Sans Arabic', file: 'brand/plex-ext.woff2', weight: '400' },
  { family: 'IBM Plex Sans Arabic', file: 'brand/plex-bold.woff2', weight: '700' },
  { family: 'IBM Plex Sans Arabic', file: 'brand/plex-bold-ext.woff2', weight: '700' },
];

let fontsLoadedPromise: Promise<void> | null = null;

export function ensureMadarFonts(): Promise<void> {
  if (typeof document === 'undefined' || typeof FontFace === 'undefined') {
    return Promise.resolve();
  }
  if (!fontsLoadedPromise) {
    fontsLoadedPromise = Promise.all(
      FONT_SPECS.map(async ({ family, file, weight }) => {
        try {
          const face = new FontFace(family, `url(${staticFile(file)}) format("woff2")`, {
            weight,
            style: 'normal',
            display: 'block',
          });
          const loaded = await face.load();
          document.fonts.add(loaded);
        } catch {
          // Allow fallback when a studio composition is previewed before brand assets are synced.
        }
      }),
    ).then(async () => {
      await document.fonts.ready;
    });
  }
  return fontsLoadedPromise;
}

export function useMadarFonts(): boolean {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const handle = delayRender('Loading Al-Madar Arabic fonts');
    let cancelled = false;
    ensureMadarFonts().finally(() => {
      if (!cancelled) setReady(true);
      continueRender(handle);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return ready;
}

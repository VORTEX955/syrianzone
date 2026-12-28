import { noise2D } from '@remotion/noise';
import { Easing, interpolate, spring, type SpringConfig } from 'remotion';

/**
 * Role-based spring presets calibrated to Prompt Motion & Apple/Linear motion craft.
 * Damping ratios: ~0.78–0.92 reads luxury/confident; ~0.55–0.68 reads energetic/playful.
 */
export const SPRING_PREMIUM: Partial<SpringConfig> = {
  damping: 22,
  stiffness: 175,
  mass: 0.95,
};

export const SPRING_SNAPPY: Partial<SpringConfig> = {
  damping: 17,
  stiffness: 265,
  mass: 0.72,
};

export const SPRING_GENTLE: Partial<SpringConfig> = {
  damping: 28,
  stiffness: 115,
  mass: 1.1,
};

export const SPRING_BOUNCY: Partial<SpringConfig> = {
  damping: 12,
  stiffness: 210,
  mass: 0.8,
};

export const SPRING_LOGO: Partial<SpringConfig> = {
  damping: 20,
  stiffness: 135,
  mass: 1.0,
};

/**
 * Role-based bezier curves: arrive slow on a long tail, leave cleanly and faster.
 */
export const EASE_ARRIVE = Easing.bezier(0.16, 1, 0.3, 1);
export const EASE_LEAVE = Easing.bezier(0.7, 0, 0.84, 0);
export const EASE_CAMERA = Easing.bezier(0.65, 0, 0.35, 1);
export const EASE_SNAP = Easing.bezier(0.22, 1, 0.36, 1);
export const EASE_SMOOTH = Easing.bezier(0.4, 0, 0.2, 1);

export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export function springProgress(
  frame: number,
  fps: number,
  delayFrames = 0,
  config: Partial<SpringConfig> = SPRING_PREMIUM,
  durationInFrames?: number,
): number {
  if (frame < delayFrames) return 0;
  return spring({
    frame: frame - delayFrames,
    fps,
    config,
    durationInFrames,
  });
}

export function arrive(
  frame: number,
  startFrame: number,
  durationFrames: number,
  easing = EASE_ARRIVE,
): number {
  return interpolate(frame, [startFrame, startFrame + Math.max(1, durationFrames)], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing,
  });
}

export function leave(
  frame: number,
  totalFrames: number,
  exitDurationFrames: number,
  easing = EASE_LEAVE,
): number {
  const start = Math.max(0, totalFrames - exitDurationFrames);
  return interpolate(frame, [start, totalFrames], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing,
  });
}

/**
 * Compute exact integer frame for a musical beat without cumulative rounding drift.
 */
export function beatFrame(beatIndex: number, bpm: number, fps: number): number {
  return Math.round((beatIndex * 60 * fps) / bpm);
}

/**
 * Subtle organic drift driven by deterministic 2D Perlin noise.
 */
export function organicDrift(
  frame: number,
  fps: number,
  seed: string,
  amplitude = 12,
  speed = 0.25,
): { x: number; y: number } {
  const t = (frame / fps) * speed;
  return {
    x: noise2D(`${seed}-x`, t, 0.13) * amplitude,
    y: noise2D(`${seed}-y`, 0.47, t) * amplitude,
  };
}

/**
 * Convert milliseconds to integer frames cleanly.
 */
export const msToFrames = (ms: number, fps: number): number => Math.round((ms / 1000) * fps);

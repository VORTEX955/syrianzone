import { clamp01, EASE_CAMERA, lerp } from '../physics.ts';

export interface DevicePose3D {
  /** Frame when the device reaches this 3D spatial pose */
  frame: number;
  rotateX?: number;
  rotateY?: number;
  rotateZ?: number;
  translateX?: number;
  translateY?: number;
  translateZ?: number;
  scale?: number;
}

export interface ResolvedPose3D {
  rotateX: number;
  rotateY: number;
  rotateZ: number;
  translateX: number;
  translateY: number;
  translateZ: number;
  scale: number;
}

export const NEUTRAL_POSE_3D: ResolvedPose3D = {
  rotateX: 0,
  rotateY: 0,
  rotateZ: 0,
  translateX: 0,
  translateY: 0,
  translateZ: 0,
  scale: 1,
};

/**
 * Smoothly interpolates an array of 3D camera/device poses using Screen-Studio easing.
 * Supports dynamic tilting, orbiting, depth pulls, and spatial pans across beats.
 */
export function interpolatePose3D(frame: number, poses?: DevicePose3D[]): ResolvedPose3D {
  if (!poses || poses.length === 0) return NEUTRAL_POSE_3D;

  let idx = 0;
  for (let i = 0; i < poses.length; i++) {
    if (poses[i].frame <= frame) idx = i;
  }

  const a = poses[idx];
  const b = poses[idx + 1] ?? a;
  const rawT = a === b ? 0 : clamp01((frame - a.frame) / Math.max(1, b.frame - a.frame));
  const k = EASE_CAMERA(rawT);

  return {
    rotateX: lerp(a.rotateX ?? 0, b.rotateX ?? 0, k),
    rotateY: lerp(a.rotateY ?? 0, b.rotateY ?? 0, k),
    rotateZ: lerp(a.rotateZ ?? 0, b.rotateZ ?? 0, k),
    translateX: lerp(a.translateX ?? 0, b.translateX ?? 0, k),
    translateY: lerp(a.translateY ?? 0, b.translateY ?? 0, k),
    translateZ: lerp(a.translateZ ?? 0, b.translateZ ?? 0, k),
    scale: lerp(a.scale ?? 1, b.scale ?? 1, k),
  };
}

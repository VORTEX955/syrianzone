import { getLength, getPointAtLength, getTangentAtLength, interpolatePath } from '@remotion/paths';
import type { Scene, VectorLayer, VectorPose } from '../schema.ts';
import { clamp01, EASE_ARRIVE, EASE_SMOOTH, lerp, msToFrames, SPRING_PREMIUM, springProgress } from './physics.ts';

export function illustrationLayers(scene: Scene): VectorLayer[] {
  return (scene.artwork ?? []).map(layer => {
    const id = layer.id;
    if (!id || !scene.styleFrames) return layer;
    const frames = scene.styleFrames.flatMap(({ atMs, layers }) => Object.hasOwn(layers, id) ? [{ ...layers[id], atMs }] : []);
    return frames.length ? { ...layer, frames } : layer;
  });
}

type SampledPose = VectorPose & { progress: number; reveal: number };

function blendPose(a: SampledPose, b: SampledPose, progress: number): SampledPose {
  const fraction = clamp01(progress);
  return {
    ...b,
    x: lerp(a.x, b.x, progress),
    y: lerp(a.y, b.y, progress),
    scale: Math.max(0, lerp(a.scale, b.scale, progress)),
    rotate: lerp(a.rotate, b.rotate, progress),
    opacity: lerp(a.opacity, b.opacity, fraction),
    draw: lerp(a.draw, b.draw, fraction),
    blur: lerp(a.blur, b.blur, fraction),
    progress: lerp(a.progress, b.progress, fraction),
    reveal: lerp(a.reveal, b.reveal, fraction),
    path: a.path && b.path && a.path !== b.path ? interpolatePath(fraction, a.path, b.path) : b.path,
  };
}

export function vectorPose(layer: VectorLayer, elapsedMs: number, fps: number): SampledPose | undefined {
  const index = layer.frames.findLastIndex(frame => frame.atMs <= elapsedMs);
  if (index === -1) return;
  const first = layer.frames[index];
  const second = layer.frames[index + 1];
  const withDefaults = (frame: VectorPose): SampledPose => ({
    ...frame, path: frame.path ?? layer.path, progress: frame.progress ?? 0, reveal: frame.reveal ?? 1,
  });
  const a = withDefaults(first);
  let pose = a;
  if (second) {
    const between = clamp01((elapsedMs - first.atMs) / (second.atMs - first.atMs));
    const progress = second.ease === 'spring'
      ? springProgress(msToFrames(elapsedMs - first.atMs, fps), fps, 0, SPRING_PREMIUM, Math.max(1, msToFrames(second.atMs - first.atMs, fps)))
      : second.ease === 'out' ? EASE_ARRIVE(between) : second.ease === 'smooth' ? EASE_SMOOTH(between) : between;
    pose = blendPose(a, withDefaults(second), progress);
  }
  if (layer.travel) {
    const distance = getLength(layer.travel.path) * pose.progress;
    const position = getPointAtLength(layer.travel.path, distance);
    const tangent = layer.travel.align ? getTangentAtLength(layer.travel.path, distance) : null;
    if (position) {
      pose = { ...pose, x: pose.x + position.x, y: pose.y + position.y,
        rotate: pose.rotate + (tangent ? Math.atan2(tangent.y, tangent.x) * 180 / Math.PI : 0) };
    }
  }
  return pose;
}

export function carryVectorPose(previous: SampledPose, next: SampledPose, elapsedMs: number, duration: number) {
  // Travel can cross the angle seam. Keep the orientation of both poses and take the shortest turn.
  const rotation = ((next.rotate - previous.rotate + 180) % 360 + 360) % 360 - 180;
  const start = { ...previous, rotate: next.rotate - rotation };
  return blendPose(start, next, EASE_SMOOTH(clamp01(elapsedMs / duration)));
}

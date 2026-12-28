import type { Interaction } from './schema.ts';

export interface CursorTarget {
  /** Normalized bounds in the same viewport as the cursor waypoints. */
  x: number;
  y: number;
  width: number;
  height: number;
}

export function withinCursorTarget(x: number, y: number, targets: CursorTarget[]) {
  return targets.some((target) => x >= target.x && x < target.x + target.width &&
    y >= target.y && y < target.y + target.height);
}

export function boundsInViewport(box: CursorTarget, width: number, height: number): CursorTarget | undefined {
  const left = Math.max(0, box.x);
  const top = Math.max(0, box.y);
  const right = Math.min(width, box.x + box.width);
  const bottom = Math.min(height, box.y + box.height);
  if (right <= left || bottom <= top) return;
  return { x: left / width, y: top / height, width: (right - left) / width, height: (bottom - top) / height };
}

export function interactionsInWindow(events: Interaction[], startMs: number, durationMs: number): Interaction[] {
  const visible = events
    .filter(({ atMs }) => atMs >= startMs && atMs < startMs + durationMs)
    .map((event) => ({ ...event, atMs: event.atMs - startMs }));
  if (startMs > 0 && !visible.some(({ atMs, type }) => atMs === 0 && type !== 'key')) {
    const last = events.findLast(({ atMs, type }) => atMs < startMs && (type === 'move' || type === 'click'));
    if (last) visible.unshift({ type: 'move', x: last.x, y: last.y, atMs: 0,
      ...(last.hand === undefined ? {} : { hand: last.hand }),
    });
  }
  return visible;
}

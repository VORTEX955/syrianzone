import { ffmpeg, run } from './project.ts';

const windowMs = 10;

/** Mark measured attacks and estimate a pulse only when enough attacks agree. */
export function locateRhythm(levels: number[]) {
  const rises = levels.map((level, i) => i === 0 ? 0 : Math.max(0, level - levels[i - 1]));
  const peaks: { atMs: number; strength: number }[] = [];
  for (let i = 1; i < rises.length; i++) {
    const level = levels[i];
    const strength = rises[i];
    const neighborhood = rises.slice(Math.max(0, i - 15), i + 16).sort((a, b) => a - b);
    const baseline = neighborhood[Math.floor(neighborhood.length * 0.75)];
    if (level < -54 || strength < Math.max(4, baseline * 2.5) || strength < (rises[i + 1] ?? 0)) continue;
    const atMs = i * windowMs;
    const last = peaks.at(-1);
    if (last && atMs - last.atMs < 90) {
      if (strength > last.strength) peaks[peaks.length - 1] = { atMs, strength };
    } else {
      peaks.push({ atMs, strength });
    }
  }

  const distanceCounts = new Map<number, number>();
  for (const [i, peak] of peaks.entries()) {
    for (let j = i + 1; j < peaks.length && peaks[j].atMs - peak.atMs <= 1000; j++) {
      const distance = peaks[j].atMs - peak.atMs;
      if (distance >= 320) distanceCounts.set(distance, (distanceCounts.get(distance) ?? 0) + 1);
    }
  }
  let period = 0;
  let support = 0;
  for (const [distance, count] of distanceCounts) {
    const matches = count + ((distanceCounts.get(distance - windowMs) ?? 0) + (distanceCounts.get(distance + windowMs) ?? 0)) * 0.75;
    if (matches > support || (matches === support && distance < period)) {
      period = distance;
      support = matches;
    }
  }
  const consistent = peaks.length >= 4 && support >= Math.max(3, (peaks.length - 1) * 0.55);
  return {
    bpm: consistent ? Math.round(60_000 / period) : null,
    attacks: peaks.map(({ atMs, strength }) => ({ atMs, strength: Math.round(strength * 10) / 10 })),
  };
}

export async function analyzeRhythm(file: string, trimMs: number, durationMs: number) {
  const output = await run(ffmpeg(), [
    '-nostdin', '-hide_banner', '-v', 'error', '-ss', String(trimMs / 1000), '-i', file,
    '-t', String(durationMs / 1000), '-map', '0:a:0', '-ac', '1', '-ar', '16000',
    '-af', `atrim=duration=${durationMs / 1000},aresample=16000,highpass=f=40,asetnsamples=n=160:p=0,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level:file=-`,
    '-f', 'null', '-',
  ], { collect: true });
  const levels = [...output.matchAll(/lavfi\.astats\.Overall\.RMS_level=(-?[\d.]+|-inf)/g)]
    .map(([, value]) => value === '-inf' ? -90 : Math.max(-90, Number(value)));
  if (!levels.length) throw new Error('FFmpeg returned no audio windows for rhythm analysis.');
  const { bpm, attacks } = locateRhythm(levels);
  return { bpm, attacks: attacks.filter(({ atMs }) => atMs < durationMs) };
}

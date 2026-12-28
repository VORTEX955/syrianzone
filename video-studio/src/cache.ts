import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { digest, studioRoot } from './project.ts';
import { resolveSfx, sfxCatalogUrl, studioSounds, type SfxCue, type SfxName } from './sfx.ts';

export const studioHdris = [
  {
    file: 'studio_small_08_2k.hdr',
    url: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/studio_small_08_2k.hdr',
    sha256: '6e677b7421f4a14f0844dece04243c4ab3f4bf1a05bf4bb79e29368b3ecc7746',
  },
  {
    file: 'studio_small_09_2k.hdr',
    url: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/studio_small_09_2k.hdr',
    sha256: '36724313c0fc66dab126ff90f081b85a0b1ef47be65eda1417bd20b033f0573f',
  },
] as const;

export const brandSfxCues: readonly SfxCue[] = [
  studioSounds.drift[0],
  studioSounds.pop[0],
  studioSounds.pop[1],
  studioSounds.pop[2],
  studioSounds.whoosh[0],
  studioSounds.whoosh[1],
  studioSounds.glass[0],
  studioSounds.felt[0],
  studioSounds.latch[0],
];

async function writeAtomic(destination: string, data: Uint8Array) {
  await mkdir(dirname(destination), { recursive: true });
  const temp = `${destination}.${process.pid}.tmp`;
  await writeFile(temp, data);
  await rename(temp, destination);
}

async function fetchBytes(url: string, timeoutMs: number): Promise<Uint8Array> {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) throw new Error(`Download failed for ${url} (HTTP ${response.status}).`);
  return new Uint8Array(await response.arrayBuffer());
}

/**
 * Ensures Poly Haven 2K studio HDRIs exist in `.cache/hdri/` (verifying SHA-256)
 * and stages them into `<publicDir>/hdri/` for Remotion / Three.js.
 */
export async function ensureStudioHdris(
  publicDir: string,
  options: { cacheDir?: string; seedDir?: string; fetcher?: (url: string) => Promise<Uint8Array> } = {},
) {
  const cacheDir = options.cacheDir ?? join(studioRoot, '.cache', 'hdri');
  const sharedHdriDir = options.seedDir ?? join(studioRoot, 'public', 'hdri');
  const fetcher = options.fetcher ?? ((url: string) => fetchBytes(url, 60_000));
  const results: { file: string; source: 'cache' | 'seeded' | 'downloaded' }[] = [];

  for (const hdri of studioHdris) {
    const cached = join(cacheDir, hdri.file);
    const seed = join(sharedHdriDir, hdri.file);
    let source: 'cache' | 'seeded' | 'downloaded' = 'cache';

    const cacheValid = existsSync(cached) && (await digest(cached)) === hdri.sha256;
    if (!cacheValid) {
      if (existsSync(seed) && (await digest(seed)) === hdri.sha256) {
        await mkdir(cacheDir, { recursive: true });
        await copyFile(seed, cached);
        source = 'seeded';
      } else {
        const bytes = await fetcher(hdri.url);
        const actual = createHash('sha256').update(bytes).digest('hex');
        if (actual !== hdri.sha256) {
          throw new Error(`Checksum mismatch for ${hdri.file}: expected ${hdri.sha256}, got ${actual}.`);
        }
        await writeAtomic(cached, bytes);
        source = 'downloaded';
      }
    }

    const target = join(publicDir, 'hdri', hdri.file);
    if (target !== cached) {
      const targetValid = existsSync(target) && (await digest(target)) === hdri.sha256;
      if (!targetValid) {
        await mkdir(dirname(target), { recursive: true });
        await copyFile(cached, target);
      }
    }
    results.push({ file: hdri.file, source });
  }

  return results;
}

/**
 * Resolves Wyzowl SFX names using a local cached `sounds.json` when available.
 */
export async function resolveCachedSfx(
  names: SfxName[],
  options: { cacheDir?: string; fetcher?: (url: string) => Promise<Uint8Array> } = {},
) {
  const cacheDir = options.cacheDir ?? join(studioRoot, '.cache', 'sfx');
  const catalogFile = join(cacheDir, 'sounds.json');
  const fetcher = options.fetcher ?? ((url: string) => fetchBytes(url, 15_000));

  return resolveSfx(names, async () => {
    if (existsSync(catalogFile)) {
      return JSON.parse(await readFile(catalogFile, 'utf8'));
    }
    const bytes = await fetcher(sfxCatalogUrl);
    await writeAtomic(catalogFile, bytes);
    return JSON.parse(new TextDecoder().decode(bytes));
  });
}

/**
 * Downloads and caches a single Wyzowl SFX cue in `.cache/sfx/` for offline rendering.
 */
export async function cacheSfxFile(
  sound: SfxCue,
  options: { cacheDir?: string; fetcher?: (url: string) => Promise<Uint8Array> } = {},
): Promise<string> {
  const cacheDir = options.cacheDir ?? join(studioRoot, '.cache', 'sfx');
  const cached = join(cacheDir, sound.file);
  if (existsSync(cached) && (await stat(cached)).size > 0) return cached;

  const fetcher = options.fetcher ?? ((url: string) => fetchBytes(url, 20_000));
  const bytes = await fetcher(sound.src);
  if (!bytes.byteLength) throw new Error(`Empty SFX payload from ${sound.src}.`);
  await writeAtomic(cached, bytes);
  return cached;
}

/**
 * Stages a list of SFX cues into `<publicDir>/sfx/<cue.file>` from `.cache/sfx/`.
 */
export async function syncStudioSfx(
  publicDir: string,
  cues: readonly SfxCue[] = brandSfxCues,
  options: { cacheDir?: string; fetcher?: (url: string) => Promise<Uint8Array> } = {},
) {
  const unique = [...new Map(cues.map((cue) => [cue.file, cue])).values()];
  await Promise.all(
    unique.map(async (cue) => {
      const cached = await cacheSfxFile(cue, options);
      const target = join(publicDir, 'sfx', cue.file);
      if (!existsSync(target) || (await stat(target)).size === 0) {
        await mkdir(dirname(target), { recursive: true });
        await copyFile(cached, target);
      }
    }),
  );
}

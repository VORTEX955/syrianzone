import { createHash } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, readFile, readdir, realpath, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { placements, sizes } from './catalog.ts';
import { assetsSchema, briefSchema, eventsSchema, storyboardSchema, type Asset } from './schema.ts';

export const studioRoot = fileURLToPath(new URL('../', import.meta.url));
export const repoRoot = resolve(studioRoot, '..');

export function projectPath(slug: string) {
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(slug)) throw new Error('Use a lowercase project slug, for example launch-video.');
  return join(studioRoot, 'projects', slug);
}

export async function initialize(root: string) {
  if (existsSync(root)) throw new Error('This project already exists. Choose a new slug to preserve its files.');
  await mkdir(root, { recursive: true });
  await Promise.all(['originals', 'capture', 'transcripts', 'exports'].map((folder) => mkdir(join(root, folder))));
  await Promise.all([
    saveJson(join(root, 'brief.json'), {
      title: '', story: '', audience: '', objective: '', language: 'ar', subject: '',
      placements: [], diagnosis: {},
      voice: '', creativeDirection: 'review', theme: 'nili-night', fps: 30, evidence: [], limitations: [],
    }),
    saveJson(join(root, 'storyboard.json'), { approved: false, scenes: [], captions: [], audio: [] }),
    saveJson(join(root, 'assets.json'), {}),
    writeFile(join(root, 'script.md'), '# Visual concept\n\n## Intended takeaway\n\n## Story and scene plan\n\n## Visual and audio direction\n\n## Review sample\n\n'),
  ]);
}

export function inside(root: string, file: string) {
  const result = resolve(root, file);
  const location = relative(root, result);
  if (location === '..' || location.startsWith('..\\') || location.startsWith('../') || isAbsolute(location)) {
    throw new Error(`Path escapes the project: ${file}`);
  }
  return result;
}

export async function inputFile(root: string, file: string) {
  const result = await realpath(inside(root, file));
  inside(await realpath(root), result);
  if (!(await stat(result)).isFile()) throw new Error(`Expected a file: ${file}`);
  return result;
}

export async function projectMotion(root: string) {
  const directory = join(root, 'motion');
  if (!existsSync(join(directory, 'scenes.tsx'))) return;
  const entry = await inputFile(root, 'motion/scenes.tsx');
  const files = (await readdir(directory, { recursive: true, withFileTypes: true }))
    .filter(file => !file.isDirectory()).map(file => relative(root, join(file.parentPath, file.name))).sort();
  return { entry, files };
}

export async function json(file: string): Promise<unknown> {
  try {
    return JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new Error(`Cannot read ${file}: ${(error as Error).message}`);
  }
}

export async function saveJson(file: string, value: unknown) {
  await mkdir(dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  await writeFile(temp, `${JSON.stringify(value, null, 2)}\n`);
  await rename(temp, file);
}

export async function digest(file: string) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

export async function loadProject(root: string, placement: string | undefined, final = false) {
  const brief = briefSchema.parse(await json(join(root, 'brief.json')));
  const destination = placement ? brief.placements.find((item) => item.id === placement) : brief.placements[0];
  if (!destination) throw new Error(`Placement ${placement} is missing from the brief.`);
  const variant = join(root, `storyboard.${destination.id}.json`);
  const storyboard = storyboardSchema.parse(await json(existsSync(variant) ? variant : join(root, 'storyboard.json')));
  const assets = assetsSchema.parse(await json(join(root, 'assets.json')));

  if (final && destination.distribution === 'paid' && !destination.overlayReview) throw new Error('Record the current paid placement overlay review in brief.json.');
  if (final && brief.voice !== 'none' && !storyboard.audio.some((track) => track.role === 'voice')) throw new Error('The brief requires a voice track.');

  const used = new Map<string, Asset>();
  const include = async (id: string | undefined, kinds: string[]) => {
    if (!id) return;
    const asset = assets[id];
    if (!asset || !kinds.includes(asset.kind)) throw new Error(`Missing or incompatible asset: ${id}`);
    if (final && (asset.status !== 'cleared' || !asset.license || !asset.usage.includes(destination.distribution))) {
      throw new Error(`Asset ${id} has no clearance for ${destination.distribution} export.`);
    }
    await inputFile(root, asset.file);
    if (asset.events) await inputFile(root, asset.events);
    used.set(id, asset);
  };
  for (const scene of storyboard.scenes) {
    await include(scene.asset, ['image', 'video', 'lottie']);
    await include(scene.plate, ['image', 'video']);
    for (const layer of scene.artwork ?? []) await include(layer.image?.asset, ['image']);
    if (scene.interactionProof || scene.focusCheckpoint) {
      const asset = used.get(scene.asset!);
      if (asset?.kind !== 'video' || !asset.events) {
        throw new Error(`Scene ${scene.id} needs a recorded video with its event file for interaction proof or checkpoint focus.`);
      }
      const { checkpoints } = eventsSchema.parse(await json(await inputFile(root, asset.events)));
      const end = scene.mediaInMs + scene.endMs - scene.startMs;
      const observed = new Map((checkpoints ?? []).map(checkpoint => [checkpoint.id, checkpoint]));
      let previous = scene.mediaInMs;
      for (const name of scene.interactionProof ?? []) {
        const atMs = observed.get(name)?.atMs;
        if (atMs === undefined || atMs < previous || atMs >= end) {
          throw new Error(`Scene ${scene.id} is missing the in-range interaction checkpoint ${name}, or the checkpoints are out of order.`);
        }
        previous = atMs;
      }
      if (scene.focusCheckpoint) {
        const { id, zoom } = scene.focusCheckpoint;
        const checkpoint = observed.get(id);
        if (!checkpoint?.bounds || checkpoint.atMs < scene.mediaInMs || checkpoint.atMs >= end) {
          throw new Error(`Scene ${scene.id} needs in-range capture bounds for checkpoint ${id}.`);
        }
        const { x, y, width, height } = checkpoint.bounds;
        scene.focus = { x: x + width / 2, y: y + height / 2, atMs: checkpoint.atMs - scene.mediaInMs, zoom };
        delete scene.focusCheckpoint;
      }
    }
  }
  for (const track of storyboard.audio) await include(track.asset, ['audio']);
  const preset = placements[destination.id];
  const dimensions = destination.dimensions ?? sizes[destination.format ?? preset.format];
  const format = dimensions[0] === dimensions[1] ? 'square' : dimensions[0] > dimensions[1] ? 'landscape' : 'portrait';
  return { brief, storyboard, destination, used, format, dimensions, safe: destination.safeArea ?? preset.safe };
}

export function run(command: string, args: string[], options: { cwd?: string; collect?: boolean } = {}) {
  return new Promise<string>((resolveResult, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd ?? studioRoot,
      env: process.env,
      windowsHide: true,
      stdio: options.collect ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    });
    let output = '';
    let errors = '';
    child.stdout?.setEncoding('utf8').on('data', (data: string) => { output += data; });
    child.stderr?.setEncoding('utf8').on('data', (data: string) => { errors += data; });
    child.once('error', (error) => reject(new Error(`${command}: ${error.message}`)));
    child.once('close', (code) => {
      if (code === 0) resolveResult(options.collect ? output + errors : '');
      else reject(new Error(`${command} exited with ${code}${errors ? `\n${errors.slice(-3500)}` : ''}`));
    });
  });
}

export const ffmpeg = () => process.env.SZ_FFMPEG ?? 'ffmpeg';
export const ffprobe = () => process.env.SZ_FFPROBE ?? 'ffprobe';

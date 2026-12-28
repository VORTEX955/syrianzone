import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { inputFile, json } from './project.ts';

const line = z.string().trim().min(1).regex(/^[^\[\]<>\r\n]+$/, 'Keep tags and stage directions out of spoken text.');
const format = z.enum(['plain', 'tagged', 'eleven-v3', 'eleven-v4']).default('plain');
const narration = z.strictObject({
  direction: line,
  beats: z.array(z.strictObject({
    text: line,
    note: line.optional(),
    tags: z.array(z.string().trim().regex(/^\[[^\[\]\r\n]{1,48}\]$/)).max(3).default([]),
    eleven: z.array(line.max(48)).max(3).optional(),
  })).min(1),
});

export function formatScript(value: unknown, option?: string) {
  const mode = format.parse(option);
  const { direction, beats } = narration.parse(value);
  const plain = beats.map(b => b.text).join('\n');
  const directions = [direction, ...beats.map((b, i) => [i + 1, b.text, b.note].filter(Boolean).join(' — '))].join('\n\n');
  const marked = beats.map(b => {
    const eleven = mode === 'eleven-v3' || mode === 'eleven-v4';
    const tags = mode === 'plain' ? [] : eleven ? b.eleven?.map(t => '[' + t + ']') ?? b.tags : b.tags;
    return [...tags, b.text].join(' ');
  }).join('\n');
  return { mode, plain, marked, directions };
}

// Only local text files. Voice casting, production and licensing stay with the creator.
export async function exportScript(root: string, option?: string) {
  const script = formatScript(await json(await inputFile(root, 'voice.json')), option);
  const dir = join(root, 'scripts');
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'plain.txt'), script.plain + '\n');
  await writeFile(join(dir, 'direction.txt'), script.directions + '\n');
  if (script.mode !== 'plain') await writeFile(join(dir, script.mode + '.txt'), script.marked + '\n');
  return dir;
}

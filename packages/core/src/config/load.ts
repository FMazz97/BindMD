// Locating and reading the configuration. Sources, from the highest:
//   1. bindmd.yaml in the project root
//   2. <!--bindmd ... --> block at the top of the main file: README.md, LEGGIMI.md, index.md, indice.md
//   3. blocks at the top of the other Markdown files of the project, in print order
//   4. defaults
// They are merged key by key: each key comes from the highest source that has it. A file opened on its own uses
// only its own block. A configuration file given on the command line replaces all of them.
import { existsSync, readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { parse as parseYaml } from 'yaml';
import type { ConfigLayer, ConfigSource, Warning } from '../types.js';

export const CONFIG_FILE = 'bindmd.yaml';
export const COMMENT_TAG = 'bindmd';
/** Main files of a project, in order of preference: the first one with a block holds the project settings */
export const MAIN_FILES = ['README.md', 'LEGGIMI.md', 'index.md', 'indice.md'];
const MAIN_RE = /^(readme|leggimi|index|indice)\.md$/i;

export const isMainFile = (file: string) => MAIN_RE.test(basename(file));

/** Matches the configuration block: "<!--bindmd" alone on the first non-blank line, closed by a "-->" line. */
const BLOCK_RE = /^﻿?(?:[ \t]*\r?\n)*<!--bindmd[ \t]*\r?\n([\s\S]*?)^[ \t]*-->[ \t]*$/m;

export interface CommentBlock {
  /** YAML text inside the block */
  yaml: string;
  /** Offsets of the whole block (from "<!--" to the end of "-->") in the Markdown text */
  start: number;
  end: number;
}

export function findCommentBlock(markdown: string): CommentBlock | null {
  const m = BLOCK_RE.exec(markdown);
  if (!m || m.index !== 0) return null;
  const start = markdown.indexOf('<!--bindmd');
  return { yaml: m[1], start, end: m[0].length };
}

/** True when the text has a "<!--bindmd" line anywhere, even where it is not read as configuration. */
export function mentionsCommentBlock(markdown: string): boolean {
  return /^[ \t]*<!--bindmd\b/m.test(markdown);
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Keys that hold an image path: relative paths are relative to the file that holds them */
export const PATH_KEYS: [string, string][] = [['header', 'logo'], ['footer', 'image']];

const toPosix = (p: string) => p.split(sep).join('/');
const isRelativePath = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '' && !isAbsolute(v) && !/^[a-z][a-z0-9+.-]*:/i.test(v);

/** Copy of `data` with its image paths moved from `fromDir` to `toDir` (relative paths only). */
export function rebasePaths(data: Obj, fromDir: string, toDir: string): Obj {
  const out = structuredClone(data);
  for (const [a, b] of PATH_KEYS) {
    const sub = out[a];
    if (isObj(sub) && isRelativePath(sub[b])) sub[b] = toPosix(relative(toDir, resolve(fromDir, sub[b] as string))) || '.';
  }
  return out;
}

function parse(text: string, where: string, warnings: Warning[], block: boolean): Obj {
  if (block && text.includes('-->')) {
    warnings.push({
      source: 'config', severity: 'error', file: where, code: 'blockContainsClose',
      message: 'the <!--bindmd block contains "-->", which closes the HTML comment early: remove it from the values',
    });
  }
  let data: unknown;
  try {
    data = parseYaml(text) ?? {};
  } catch (e) {
    warnings.push({ source: 'config', severity: 'error', file: where, code: 'invalidYaml', args: [(e as Error).message], message: `invalid YAML: ${(e as Error).message}` });
    return {};
  }
  if (!isObj(data)) {
    warnings.push({ source: 'config', severity: 'warning', file: where, code: 'notAMap', message: 'the configuration must be a YAML map; ignored' });
    return {};
  }
  return data;
}

const nameIn = (root: string, path: string) => toPosix(relative(root, path)) || basename(path);

/** Reads one source; null when the file has no block (or does not exist). */
async function readLayer(level: ConfigLayer['level'], path: string, root: string, warnings: Warning[]): Promise<ConfigLayer | null> {
  if (!existsSync(path)) return null;
  const text = await readFile(path, 'utf8');
  const where = nameIn(root, path);
  if (level === 'yaml' || level === 'external') return { level, path, data: rebasePaths(parse(text, where, warnings, false), dirname(path), root) };
  const block = findCommentBlock(text);
  if (!block) return null;
  return { level, path, data: rebasePaths(parse(block.yaml, where, warnings, true), dirname(path), root) };
}

/** Main files present in the root, in order of preference (actual names on disk). */
export function mainFiles(root: string): string[] {
  let names: string[];
  try { names = readdirSync(root); } catch { return []; }
  const rank = (n: string) => MAIN_FILES.findIndex((m) => m.toLowerCase() === n.toLowerCase());
  return names.filter((n) => MAIN_RE.test(n)).sort((a, b) => rank(a) - rank(b)).map((n) => join(root, n));
}

export interface LoadConfigOptions {
  /** Single-file mode: the configuration can only come from this file's block */
  singleFile?: string;
  /** Configuration file outside the project (command line): replaces every other source */
  external?: string;
}

/** The sources above the files of the project: external file, or bindmd.yaml and the block of the main file. */
export async function loadConfigLayers(root: string, opts: LoadConfigOptions = {}): Promise<{ layers: ConfigLayer[]; warnings: Warning[] }> {
  const warnings: Warning[] = [];
  const layers: ConfigLayer[] = [];
  const add = (l: ConfigLayer | null) => { if (l) layers.push(l); };
  if (opts.external) add(await readLayer('external', resolve(opts.external), root, warnings));
  else if (opts.singleFile) add(await readLayer('file', opts.singleFile, root, warnings));
  else {
    add(await readLayer('yaml', join(root, CONFIG_FILE), root, warnings));
    for (const f of mainFiles(root)) {
      const l = await readLayer('main', f, root, warnings);
      if (l) { add(l); break; }
    }
  }
  return { layers, warnings };
}

/** Blocks of the project files (print order), except the files that are already a source. */
export async function fileLayers(root: string, files: string[], skip: Set<string>, warnings: Warning[]): Promise<ConfigLayer[]> {
  const out: ConfigLayer[] = [];
  for (const f of files) {
    const abs = join(root, f);
    if (skip.has(abs)) continue;
    const l = await readLayer('file', abs, root, warnings);
    if (l) out.push(l);
  }
  return out;
}

/** Merges the sources key by key: the first (highest) that has a key wins; maps are merged inside. */
export function mergeLayers(layers: ConfigLayer[]): Obj {
  const merge = (high: Obj, low: Obj): Obj => {
    const out: Obj = structuredClone(high);
    for (const [k, v] of Object.entries(low)) {
      if (!(k in out) || out[k] === null || out[k] === undefined) out[k] = structuredClone(v);
      else if (isObj(out[k]) && isObj(v)) out[k] = merge(out[k] as Obj, v);
    }
    return out;
  };
  return layers.reduce<Obj>((acc, l) => merge(acc, l.data), {});
}

const canonical = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(canonical)
    : isObj(v) ? Object.fromEntries(Object.keys(v).sort().filter((k) => v[k] !== null && v[k] !== undefined).map((k) => [k, canonical(v[k])]))
      : v;
export const sameValues = (a: unknown, b: unknown) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

/** More than one source in the project, and not all of them equal to the merged result. */
export function layersMisaligned(layers: ConfigLayer[], merged: Obj): boolean {
  const own = layers.filter((l) => l.level !== 'external');
  return own.length > 1 && own.some((l) => !sameValues(l.data, merged));
}

export function sourceOf(layers: ConfigLayer[]): ConfigSource {
  const top = layers[0];
  if (!top) return { kind: 'none' };
  return { kind: top.level === 'yaml' ? 'yaml' : top.level === 'external' ? 'external' : 'comment', path: top.path };
}

/** Blocks that are not read because they are not at the top of their file. */
export async function misplacedBlocks(root: string, files: string[]): Promise<Warning[]> {
  const out: Warning[] = [];
  for (const f of files) {
    let text: string;
    try { text = await readFile(join(root, f), 'utf8'); } catch { continue; }
    if (mentionsCommentBlock(text) && !findCommentBlock(text)) {
      out.push({ source: 'config', severity: 'warning', file: f, code: 'blockNotAtTop', message: 'the <!--bindmd block is ignored: it must be at the very top of the file' });
    }
  }
  return out;
}

/**
 * True when a Markdown file should open its folder as a project: bindmd.yaml next to it, or the file is a main file
 * (README.md, LEGGIMI.md, index.md, indice.md) with a <!--bindmd block. Any other file opens on its own.
 */
export async function opensAsProject(file: string, folder: string): Promise<boolean> {
  if (existsSync(join(folder, CONFIG_FILE))) return true;
  if (!isMainFile(file) || !existsSync(file)) return false;
  return findCommentBlock(await readFile(file, 'utf8')) !== null;
}

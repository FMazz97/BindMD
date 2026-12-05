// Writing the print settings of the interface (phase 4). The new values go into every configuration source of the
// project (so the sources stay aligned, see align.ts) with the same in-place editing: comments, quotes and the order
// of the existing keys are kept. Keys written for the first time get a comment on their line that says what they do
// (texts from the interface, in its language). A project without configuration gets one where the user chose:
// bindmd.yaml in the root or a <!--bindmd block at the top of a Markdown file.
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { isMap, isPair, isScalar, parseDocument, type Node } from 'yaml';
import type { ConfigLayer, Project } from '../types.js';
import { writeValues } from './align.js';
import { CONFIG_FILE, findCommentBlock, mergeLayers, rebasePaths, sameValues } from './load.js';
import { DEFAULTS } from './schema.js';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Where a project without configuration gets one */
export type ConfigTarget = { kind: 'yaml' } | { kind: 'block'; file: string };

export interface SaveConfigOptions {
  /** Needed when the project has no configuration yet (single file: always its own block) */
  create?: ConfigTarget;
  /** Comment of each key written for the first time, by its path ("page.margins.top"), maps included ("page") */
  comments?: Record<string, string>;
  /** First line of a new file or block: what it is */
  intro?: string;
}

export class ConfigTargetNeeded extends Error {
  constructor() { super('the project has no configuration: choose where to create it'); }
}

/** Leaves of a map (scalars, lists and empty maps), with their key paths. */
function leaves(o: Obj, prefix: string[] = []): [string[], unknown][] {
  return Object.entries(o).flatMap(([k, v]) => (isObj(v) && Object.keys(v).length ? leaves(v, [...prefix, k]) : [[[...prefix, k], v] as [string[], unknown]]));
}
const getPath = (o: unknown, path: string[]): unknown => path.reduce<unknown>((cur, k) => (isObj(cur) ? cur[k] : undefined), o);
function setPath(o: Obj, path: string[], value: unknown) {
  let cur = o;
  for (const k of path.slice(0, -1)) {
    if (!isObj(cur[k])) cur[k] = {};
    cur = cur[k] as Obj;
  }
  cur[path[path.length - 1]] = structuredClone(value);
}

/**
 * The values to write: those that differ from the defaults, and those that a source already holds (also when they
 * go back to the default, so the source follows). Keys the user never set stay out of the files.
 */
export function valuesToWrite(values: Obj, current: Obj): Obj {
  const out: Obj = {};
  for (const [path, v] of leaves(values)) {
    const def = getPath(DEFAULTS, path);
    if (sameValues(v, def) && getPath(current, path) === undefined) continue;
    setPath(out, path, v);
  }
  return out;
}

/** Paths (maps included) present in a YAML text. */
function presentPaths(yamlText: string): Set<string> {
  const out = new Set<string>();
  const walk = (node: unknown, prefix: string[]) => {
    if (!isMap(node)) return;
    for (const item of node.items) {
      if (!isPair(item) || !isScalar(item.key)) continue;
      const path = [...prefix, String(item.key.value)];
      out.add(path.join('.'));
      walk(item.value, path);
    }
  };
  walk(parseDocument(yamlText).contents, []);
  return out;
}

const COMMENT_COLUMN = 25;

/** Adds the comments of the keys that were not in `before` (on their line, if it has no comment yet). */
function addComments(text: string, before: Set<string>, comments: Record<string, string>): string {
  const doc = parseDocument(text);
  const ends: { at: number; comment: string }[] = [];
  const walk = (node: unknown, prefix: string[]) => {
    if (!isMap(node) || node.flow) return;
    for (const item of node.items) {
      if (!isPair(item) || !isScalar(item.key) || !item.key.range) continue;
      const path = [...prefix, String(item.key.value)];
      const key = path.join('.');
      const comment = comments[key];
      if (comment && !before.has(key)) {
        // end of the line of the key ("page:" or "size: A4")
        const eol = text.indexOf('\n', item.key.range[0]);
        const at = eol === -1 ? text.length : eol;
        const line = text.slice(text.lastIndexOf('\n', item.key.range[0] - 1) + 1, at);
        if (!line.includes('#')) ends.push({ at, comment });
      }
      walk(item.value as Node, path);
    }
  };
  walk(doc.contents, []);
  let out = text;
  for (const e of ends.sort((a, b) => b.at - a.at)) {
    const lineStart = out.lastIndexOf('\n', e.at - 1) + 1;
    const len = e.at - lineStart;
    out = out.slice(0, e.at) + ' '.repeat(Math.max(2, COMMENT_COLUMN - len)) + '# ' + e.comment.replace(/\r?\n/g, ' ') + out.slice(e.at);
  }
  return out;
}

/** YAML text with `target` written over it and comments on the new keys. */
function writeYaml(yamlText: string, target: Obj, comments: Record<string, string>): string {
  const before = presentPaths(yamlText);
  const written = writeValues(yamlText, target);
  return written === yamlText ? yamlText : addComments(written, before, comments);
}

const nameIn = (root: string, path: string) => relative(root, path).split(sep).join('/');

async function readText(path: string): Promise<{ text: string; crlf: boolean; bom: boolean }> {
  let raw = await readFile(path, 'utf8');
  const bom = raw.startsWith('﻿');
  if (bom) raw = raw.slice(1);
  const crlf = raw.includes('\r\n');
  return { text: crlf ? raw.replace(/\r\n/g, '\n') : raw, crlf, bom };
}
const writeText = (path: string, f: { text: string; crlf: boolean; bom: boolean }) =>
  writeFile(path, (f.bom ? '﻿' : '') + (f.crlf ? f.text.replace(/\n/g, '\r\n') : f.text), 'utf8');

/** A <!--bindmd block holding `yaml`, checked for "-->" (it would close the comment early). */
function blockText(yaml: string, where: string): string {
  if (yaml.includes('-->')) throw new Error(`${where}: a value contains "-->", which cannot go in a <!--bindmd block`);
  return '<!--bindmd\n' + (yaml.endsWith('\n') ? yaml : yaml + '\n') + '-->';
}

/**
 * Writes the print settings `values` (the whole configuration as the interface shows it, image paths relative to the
 * root) into the configuration of the project. Returns the files changed.
 */
export async function saveConfig(project: Project, values: Obj, opts: SaveConfigOptions = {}): Promise<string[]> {
  const root = project.root;
  if (project.configLayers.some((l) => l.level === 'external')) throw new Error('the configuration comes from a file given on the command line: it is not written');
  const comments = opts.comments ?? {};
  const intro = opts.intro ? `# ${opts.intro.replace(/\r?\n/g, ' ')}\n` : '';
  let layers: ConfigLayer[] = project.configLayers;
  const current = mergeLayers(layers);
  const toWrite = valuesToWrite(values, current);
  const merged: Obj = structuredClone(current);
  for (const [path, v] of leaves(toWrite)) setPath(merged, path, v);
  const changed: string[] = [];

  if (!layers.length) {
    if (!Object.keys(toWrite).length) return [];
    const create: ConfigTarget | undefined = project.singleFile ? { kind: 'block', file: project.files[0] } : opts.create;
    if (!create) throw new ConfigTargetNeeded();
    if (create.kind === 'yaml') {
      const path = join(root, CONFIG_FILE);
      if (existsSync(path)) throw new Error(`${CONFIG_FILE} exists already: open the project again`);
      await writeFile(path, writeYaml(intro, rebasePaths(merged, root, root), comments), 'utf8');
      return [path];
    }
    const path = join(root, create.file);
    const f = await readText(path);
    if (findCommentBlock(f.text)) throw new Error(`${create.file} has a <!--bindmd block already: open the project again`);
    const yaml = writeYaml(intro, rebasePaths(merged, root, dirname(path)), comments);
    f.text = blockText(yaml, create.file) + '\n\n' + f.text.replace(/^\s*\n/, '');
    await writeText(path, f);
    return [path];
  }

  layers = layers.filter((l) => l.level !== 'external');
  for (const l of layers) {
    // image paths are relative to the file that holds them
    const target = rebasePaths(merged, root, dirname(l.path));
    const f = await readText(l.path);
    let out: string;
    if (l.level === 'yaml') {
      out = writeYaml(f.text, target, comments);
    } else {
      const block = findCommentBlock(f.text);
      if (!block) continue;
      const yaml = writeYaml(block.yaml, target, comments);
      if (yaml === block.yaml) continue;
      out = f.text.slice(0, block.start) + blockText(yaml, nameIn(root, l.path)) + f.text.slice(block.end);
    }
    if (out === f.text) continue;
    await writeText(l.path, { ...f, text: out });
    changed.push(l.path);
  }
  return changed;
}

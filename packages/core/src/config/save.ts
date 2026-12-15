// Writing the print settings of the interface (phase 4). The new values go into every configuration source of the
// project (so the sources stay aligned, see align.ts) with the same in-place editing: comments, quotes and the order
// of the existing keys are kept. Keys written for the first time get a comment on their line that says what they do
// (texts from the interface, in the language of the document); the comments BindMD wrote in another language are
// translated, those written by hand stay. A project without configuration gets one where the user chose:
// bindmd.yaml in the root or a <!--bindmd block at the top of a Markdown file.
import { readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { isMap, isPair, isScalar, parseDocument, type Node } from 'yaml';
import type { ConfigLayer, Project } from '../types.js';
import { removeValues, writeValues } from './align.js';
import { CONFIG_FILE, findCommentBlock, mainFiles, mergeLayers, rebasePaths, sameValues } from './load.js';
import { DEFAULTS, OBSOLETE_KEYS } from './schema.js';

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
  /** Comments and first lines BindMD wrote in another language: replaced by those of `comments` and by `intro`
   *  (key path -> comment; old first line -> new first line) */
  translate?: { comments: Record<string, string>; intros: Record<string, string> };
  /**
   * Write every setting, defaults included: the PDF then comes out the same on any computer, whatever the defaults
   * of the program or of its settings there. Otherwise only the values that differ from the defaults are written and
   * every other setting is removed from the sources (the host turns the values that follow the app, such as the
   * language, into their empty default first).
   */
  all?: boolean;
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

/** The values to write: every one with `all`, else those that differ from the defaults. */
export function valuesToWrite(values: Obj, all = false): Obj {
  const out: Obj = {};
  for (const [path, v] of leaves(values)) {
    if (!all && sameValues(v, getPath(DEFAULTS, path))) continue;
    setPath(out, path, v);
  }
  return out;
}

/** A setting of the schema (or a rule of lint.rules): unknown keys written by hand are never removed */
const knownPath = (path: string[]) => getPath(DEFAULTS, path) !== undefined || (path[0] === 'lint' && path[1] === 'rules' && path.length > 2);

/**
 * Settings of the sources to remove: those that are not written (back to the default, without `all`) and the rules
 * of lint.rules that the values no longer hold.
 */
export function valuesToRemove(current: Obj, toWrite: Obj): string[][] {
  const obsolete = OBSOLETE_KEYS.filter((k) => k in current).map((k) => [k]);
  return [...obsolete, ...leaves(current).map(([path]) => path).filter((path) => knownPath(path) && getPath(toWrite, path) === undefined)];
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

/**
 * Comments of BindMD in another language (`known`: the same key's comment in that language) replaced by those of
 * `comments`, aligned as new ones; comments written by hand are kept.
 */
function translateComments(text: string, comments: Record<string, string>, known: Record<string, string>): string {
  const doc = parseDocument(text);
  const edits: { from: number; to: number; insert: string }[] = [];
  const walk = (node: unknown, prefix: string[]) => {
    if (!isMap(node) || node.flow) return;
    for (const item of node.items) {
      if (!isPair(item) || !isScalar(item.key) || !item.key.range) continue;
      const path = [...prefix, String(item.key.value)];
      const key = path.join('.');
      const eol = text.indexOf('\n', item.key.range[0]);
      const lineEnd = eol === -1 ? text.length : eol;
      // the comment follows the value on the same line ("size: A4  # ...") or the key of a map ("page:  # ...")
      const value = item.value as Node | null;
      let valueEnd = isScalar(value) && value.range && value.range[1] <= lineEnd ? value.range[1] : item.key.range[1];
      if (text[valueEnd] === ':') valueEnd++;
      const rest = text.slice(valueEnd, lineEnd);
      const m = /^(.*?)(\s+)#\s?(.*)$/.exec(rest);
      if (m && !m[1].trim().length) {
        const old = m[3].trim();
        const next = comments[key];
        if (next && old !== next && known[key] === old) {
          const from = valueEnd;
          const lineStart = text.lastIndexOf('\n', from - 1) + 1;
          edits.push({ from, to: lineEnd, insert: ' '.repeat(Math.max(2, COMMENT_COLUMN - (from - lineStart))) + '# ' + next.replace(/\r?\n/g, ' ') });
        }
      }
      walk(item.value as Node, path);
    }
  };
  walk(doc.contents, []);
  let out = text;
  for (const e of edits.sort((a, b) => b.from - a.from)) out = out.slice(0, e.from) + e.insert + out.slice(e.to);
  return out;
}

/** First line of BindMD in another language (`intros`: old -> new) replaced */
function translateIntro(text: string, intros: Record<string, string>): string {
  const nl = text.indexOf('\n');
  const first = (nl === -1 ? text : text.slice(0, nl)).replace(/^#\s?/, '').trim();
  const next = text.startsWith('#') ? intros[first] : undefined;
  return next ? `# ${next.replace(/\r?\n/g, ' ')}` + (nl === -1 ? '' : text.slice(nl)) : text;
}

/** YAML text with `target` written over it, the keys at `remove` taken away and comments on the new keys. */
function writeYaml(yamlText: string, target: Obj, comments: Record<string, string>, remove: string[][] = [],
  translate?: SaveConfigOptions['translate']): string {
  const before = presentPaths(yamlText);
  let written = removeValues(writeValues(yamlText, target), remove);
  if (translate) written = translateIntro(translateComments(written, comments, translate.comments), translate.intros);
  if (written === yamlText) return yamlText;
  const out = addComments(written, before, comments);
  // never write a configuration that would not be read back
  const check = parseDocument(out);
  if (check.errors.length) throw new Error(`the settings were not written: the result would not be valid YAML (${check.errors[0].message})`);
  return out;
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
  const toWrite = valuesToWrite(values, opts.all);
  const remove = valuesToRemove(current, toWrite);
  const changed: string[] = [];

  if (!layers.length) {
    if (!Object.keys(toWrite).length) return [];
    const create: ConfigTarget | undefined = project.singleFile ? { kind: 'block', file: project.files[0] } : opts.create;
    if (!create) throw new ConfigTargetNeeded();
    if (create.kind === 'yaml') {
      const path = join(root, CONFIG_FILE);
      if (existsSync(path)) throw new Error(`${CONFIG_FILE} exists already: open the project again`);
      await writeFile(path, writeYaml(intro, rebasePaths(toWrite, root, root), comments), 'utf8');
      return [path];
    }
    const path = join(root, create.file);
    const f = await readText(path);
    if (findCommentBlock(f.text)) throw new Error(`${create.file} has a <!--bindmd block already: open the project again`);
    const yaml = writeYaml(intro, rebasePaths(toWrite, root, dirname(path)), comments);
    f.text = blockText(yaml, create.file) + '\n\n' + f.text.replace(/^\s*\n/, '');
    await writeText(path, f);
    return [path];
  }

  layers = layers.filter((l) => l.level !== 'external');
  for (const l of layers) {
    // image paths are relative to the file that holds them
    const target = rebasePaths(toWrite, root, dirname(l.path));
    const f = await readText(l.path);
    let out: string;
    if (l.level === 'yaml') {
      out = writeYaml(f.text, target, comments, remove, opts.translate);
    } else {
      const block = findCommentBlock(f.text);
      if (!block) continue;
      const yaml = writeYaml(block.yaml, target, comments, remove, opts.translate);
      if (yaml === block.yaml) continue;
      out = f.text.slice(0, block.start) + blockText(yaml, nameIn(root, l.path)) + f.text.slice(block.end);
    }
    if (out === f.text) continue;
    await writeText(l.path, { ...f, text: out });
    changed.push(l.path);
  }
  return changed;
}

export interface MoveConfigOptions {
  /** First line of bindmd.yaml and of a block (what it is): the one of the old place becomes the one of the new */
  intro?: { yaml: string; block: string };
}

/**
 * Moves the configuration of the project between bindmd.yaml and the <!--bindmd block at the top of the main file
 * (without a main file: of the first file of the list). The text moves as it is, comments included; with both
 * places present the values of the merged configuration go into the new place and the old one is removed. Returns the
 * files changed (a removed bindmd.yaml included).
 */
export async function moveConfig(project: Project, to: 'yaml' | 'block', opts: MoveConfigOptions = {}): Promise<string[]> {
  const root = project.root;
  if (project.singleFile) throw new Error('a file opened alone keeps its settings in its own block');
  if (project.configLayers.some((l) => l.level === 'external')) throw new Error('the configuration comes from a file given on the command line: it is not moved');
  const yamlLayer = project.configLayers.find((l) => l.level === 'yaml');
  const mainLayer = project.configLayers.find((l) => l.level === 'main');
  const merged = mergeLayers([yamlLayer, mainLayer].filter((l): l is ConfigLayer => !!l));
  const swapIntro = (yaml: string, from: string | undefined, into: string | undefined) => {
    if (!from || !into) return yaml;
    const first = `# ${from.replace(/\r?\n/g, ' ')}`;
    return yaml.startsWith(first + '\n') || yaml === first ? `# ${into.replace(/\r?\n/g, ' ')}` + yaml.slice(first.length) : yaml;
  };

  if (to === 'block') {
    if (!yamlLayer) throw new Error(`there is no ${CONFIG_FILE} to move`);
    const first = project.files[0] ? join(root, project.files[0]) : undefined;
    const file = mainLayer?.path ?? mainFiles(root)[0] ?? first;
    if (!file) throw new Error('no Markdown file to hold the settings');
    const where = nameIn(root, file);
    const md = await readText(file);
    const yamlFile = await readText(yamlLayer.path);
    const block = findCommentBlock(md.text);
    if (block) {
      // both places: the merged values into the block
      const yaml = writeValues(block.yaml, rebasePaths(merged, root, dirname(file)));
      md.text = md.text.slice(0, block.start) + blockText(yaml, where) + md.text.slice(block.end);
    } else {
      let yaml = swapIntro(yamlFile.text, opts.intro?.yaml, opts.intro?.block);
      yaml = writeValues(yaml, rebasePaths(merged, root, dirname(file)));
      md.text = blockText(yaml, where) + '\n\n' + md.text.replace(/^\s*\n/, '');
    }
    await writeText(file, md);
    await rm(yamlLayer.path);
    return [file, yamlLayer.path];
  }

  if (!mainLayer) throw new Error('there is no <!--bindmd block in the main file to move');
  const md = await readText(mainLayer.path);
  const block = findCommentBlock(md.text);
  if (!block) throw new Error('there is no <!--bindmd block in the main file to move');
  const path = join(root, CONFIG_FILE);
  let yaml: string;
  let file = { text: '', crlf: md.crlf, bom: false };
  if (yamlLayer) {
    file = await readText(yamlLayer.path);
    yaml = writeValues(file.text, rebasePaths(merged, root, root));
  } else {
    if (existsSync(path)) throw new Error(`${CONFIG_FILE} exists already: open the project again`);
    yaml = writeValues(swapIntro(block.yaml, opts.intro?.block, opts.intro?.yaml), rebasePaths(merged, root, root));
  }
  await writeText(path, { ...file, text: yaml });
  // the block and the blank lines after it go away
  md.text = md.text.slice(0, block.start) + md.text.slice(block.end).replace(/^\s*\n/, '');
  await writeText(mainLayer.path, md);
  return [mainLayer.path, path];
}

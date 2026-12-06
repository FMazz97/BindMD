// Aligning the configuration sources of a project: the merged configuration (each key from the highest source that
// has it) is written into every source, so that they all hold the same values. The text is edited in place: only
// the values that differ are replaced and the missing keys are added, so comments, their alignment, quotes and the
// order of the existing keys stay as they were written.
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, relative, sep } from 'node:path';
import { isMap, isScalar, isSeq, parseDocument, stringify, type Document, type Node } from 'yaml';
import type { ConfigLayer } from '../types.js';
import { findCommentBlock, mergeLayers, rebasePaths, sameValues } from './load.js';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Leaves of a map (scalars and lists), with their key paths. */
function leaves(o: Obj, prefix: string[] = []): [string[], unknown][] {
  return Object.entries(o).flatMap(([k, v]) => (isObj(v) && Object.keys(v).length ? leaves(v, [...prefix, k]) : [[[...prefix, k], v] as [string[], unknown]]));
}

const getPath = (o: unknown, path: string[]): unknown => path.reduce<unknown>((cur, k) => (isObj(cur) ? cur[k] : undefined), o);

/** A value written on one line: scalars as YAML, lists and maps in flow style. */
const inline = (v: unknown) => (typeof v === 'object' && v !== null ? JSON.stringify(v) : stringify(v).trimEnd());

const column = (text: string, offset: number) => offset - (text.lastIndexOf('\n', offset - 1) + 1);

function parse(text: string): Document {
  const doc = parseDocument(text);
  if (doc.errors.length) throw new Error(`invalid YAML: ${doc.errors[0].message}`);
  if (doc.contents !== null && !isMap(doc.contents)) throw new Error('the configuration is not a YAML map');
  return doc;
}

/** Adds `value` at `path`, below the deepest map of the path that exists. False if the path is blocked. */
function insert(text: string, path: string[], value: unknown): string | null {
  const doc = parse(text);
  let depth = 0;
  let parent: Node | null = doc.contents as Node | null;
  while (depth < path.length - 1) {
    const next = doc.getIn(path.slice(0, depth + 1), true) as Node | undefined;
    if (next === undefined || (isScalar(next) && next.value === null)) break;
    if (!isMap(next) || next.flow) return null;   // a value that is not a block map is in the way
    parent = next;
    depth++;
  }
  // the part of the path that is missing, as a block of YAML
  let sub: unknown = value;
  for (let i = path.length - 1; i > depth; i--) sub = { [path[i]]: sub };
  let block = stringify({ [path[depth]]: sub }, { lineWidth: 0 });
  const existing = depth > 0 ? doc.getIn(path.slice(0, depth + 1), true) as Node | undefined : undefined;
  if (existing && isScalar(existing)) return null;   // "key:" with no value: leave it to the fallback

  if (!parent || !isMap(parent) || !parent.items.length || !parent.range) {
    // empty document: at the end
    return text + (text && !text.endsWith('\n') ? '\n' : '') + block;
  }
  if (parent.flow) return null;
  const firstKey = parent.items[0].key as Node | null;
  const indent = firstKey?.range ? column(text, firstKey.range[0]) : 0;
  block = block.trimEnd().split('\n').map((l) => ' '.repeat(indent) + l).join('\n') + '\n';
  // after the last line of the map (its comments on the same line included)
  let at = parent.range[1];
  if (at > 0 && text[at - 1] !== '\n') {
    const eol = text.indexOf('\n', at);
    at = eol === -1 ? text.length : eol + 1;
  }
  const before = text.slice(0, at);
  return before + (before && !before.endsWith('\n') ? '\n' : '') + block + text.slice(at);
}

interface Edit { from: number; to: number; text: string }

/**
 * The edit that writes `value` in place of `node` (the value of the key at `path`). Lists and maps that are not empty
 * are written as blocks, one indent under their key; empty ones and scalars on one line. The line break after the old
 * value stays: a block value ends with it, and replacing it whole would join the next key to the new value.
 */
function replaceEdit(text: string, doc: Document, path: string[], node: Node, value: unknown): Edit {
  const [start, end] = node.range!;
  let to = end;
  while (to > start && /\s/.test(text[to - 1])) to--;
  const multi = (Array.isArray(value) && value.length > 0) || (isObj(value) && Object.keys(value).length > 0);
  const block = (isMap(node) || isSeq(node)) && !node.flow;
  if (!multi) return { from: start, to, text: inline(value) };
  // column of the key: the block goes one level (two spaces) under it
  const parent = (path.length > 1 ? doc.getIn(path.slice(0, -1), true) : doc.contents) as Node | null;
  const pair = isMap(parent) ? parent.items.find((p) => isScalar(p.key) && String(p.key.value) === path[path.length - 1]) : undefined;
  const keyNode = pair?.key as Node | undefined;
  const indent = (keyNode?.range ? column(text, keyNode.range[0]) : 0) + 2;
  const lines = stringify(value, { lineWidth: 0 }).trimEnd().split('\n').map((l) => ' '.repeat(indent) + l).join('\n');
  if (block) {
    // from the start of the first line of the old block
    return { from: text.lastIndexOf('\n', start - 1) + 1, to, text: lines };
  }
  // a value on the line of its key ("files: []   # comment"): the comment stays on that line, the block goes below
  const eolAt = text.indexOf('\n', end);
  const eol = eolAt === -1 ? text.length : eolAt;
  let from = start;
  while (from > 0 && (text[from - 1] === ' ' || text[from - 1] === '\t')) from--;
  return { from, to: eol, text: text.slice(end, eol).trimEnd() + '\n' + lines };
}

/** YAML text with the values of `target` written over it; unchanged text when nothing differs. */
export function writeValues(yamlText: string, target: Obj): string {
  let text = yamlText;
  const doc = parse(text);
  const current = doc.toJS() ?? {};
  const edits: Edit[] = [];
  const missing: [string[], unknown][] = [];
  for (const [path, value] of leaves(target)) {
    if (sameValues(getPath(current, path), value)) continue;
    const node = doc.getIn(path, true) as Node | undefined;
    if (node && node.range && !(isScalar(node) && node.value === null && node.range[0] === node.range[1])) {
      edits.push(replaceEdit(text, doc, path, node, value));
    } else {
      missing.push([path, value]);
    }
  }
  for (const e of edits.sort((a, b) => b.from - a.from)) text = text.slice(0, e.from) + e.text + text.slice(e.to);
  for (const [path, value] of missing) {
    const next = insert(text, path, value);
    if (next !== null) { text = next; continue; }
    // unusual layout: let the YAML library write it (comments kept, spacing normalized)
    const d = parse(text);
    d.setIn(path, d.createNode(value));
    text = d.toString({ lineWidth: 0 });
  }
  return text;
}

/**
 * YAML text without the keys at `paths` (their whole lines, comments on them included); a map left empty goes too.
 * Comments on lines of their own stay. Missing paths are ignored.
 */
export function removeValues(yamlText: string, paths: string[][]): string {
  let text = yamlText;
  for (const path of paths) text = removeOne(text, path);
  return text;
}

function removeOne(text: string, path: string[]): string {
  if (!path.length) return text;
  const doc = parse(text);
  const parentPath = path.slice(0, -1);
  const parent = (parentPath.length ? doc.getIn(parentPath, true) : doc.contents) as Node | null;
  if (!isMap(parent)) return text;
  const pair = parent.items.find((p) => isScalar(p.key) && String(p.key.value) === path[path.length - 1]);
  if (!pair) return text;
  const key = pair.key as Node;
  let out: string;
  if (parent.flow || !key.range) {
    doc.deleteIn(path);
    out = doc.toString({ lineWidth: 0 });
  } else {
    const from = text.lastIndexOf('\n', key.range[0] - 1) + 1;
    const value = pair.value as Node | null;
    let end = value?.range ? value.range[1] : key.range[1];
    while (end > from && /\s/.test(text[end - 1])) end--;
    // to the end of its last line (a comment on it included), line break included
    const eol = text.indexOf('\n', end);
    out = text.slice(0, from) + text.slice(eol === -1 ? text.length : eol + 1);
  }
  if (parentPath.length) {
    // the map left without keys ("lint:" alone, maybe with its comment) goes too
    const left = parse(out).getIn(parentPath, true) as Node | undefined;
    if ((isMap(left) && !left.items.length) || (isScalar(left) && left.value === null)) return removeOne(out, parentPath);
  }
  return out;
}

/** Writes the merged configuration into every source of the project. Returns the files changed. */
export async function alignConfig(root: string, layers: ConfigLayer[]): Promise<string[]> {
  const own = layers.filter((l) => l.level !== 'external');
  const merged = mergeLayers(own);
  const changed: string[] = [];
  for (const l of own) {
    // image paths are relative to the file that holds them
    const target = rebasePaths(merged, root, dirname(l.path));
    const raw = await readFile(l.path, 'utf8');
    const crlf = raw.includes('\r\n');
    const text = crlf ? raw.replace(/\r\n/g, '\n') : raw;
    let out: string;
    if (l.level === 'yaml') {
      out = writeValues(text, target);
    } else {
      const block = findCommentBlock(text);
      if (!block) continue;
      const yaml = writeValues(block.yaml, target);
      if (yaml === block.yaml) continue;
      if (yaml.includes('-->')) throw new Error(`${relative(root, l.path).split(sep).join('/')}: a value contains "-->", which cannot go in a <!--bindmd block`);
      out = text.slice(0, block.start) + '<!--bindmd\n' + (yaml.endsWith('\n') ? yaml : yaml + '\n') + '-->' + text.slice(block.end);
    }
    if (out === text) continue;
    await writeFile(l.path, crlf ? out.replace(/\n/g, '\r\n') : out, 'utf8');
    changed.push(l.path);
  }
  return changed;
}

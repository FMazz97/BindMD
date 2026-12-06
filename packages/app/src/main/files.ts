// Files of the open workspace: reading, saving, creating, renaming, deleting (to the recycle bin) and watching.
// Every path is relative to the workspace root and must stay inside it.
import { shell } from 'electron';
import { existsSync, watch, type FSWatcher } from 'node:fs';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import type { FileText } from '../shared/types.js';

const BOM = String.fromCharCode(0xfeff);

export class FileError extends Error {
  constructor(readonly code: 'exists' | 'invalidName' | 'badExtension' | 'outside' | 'notFound', detail: string) {
    super(`${code}: ${detail}`);
  }
}

/** Absolute path of `rel` inside `root`; throws if it would leave the root. */
export function inside(root: string, rel: string): string {
  const abs = resolve(root, rel);
  const r = relative(root, abs);
  if (r.startsWith('..') || isAbsolute(r)) throw new FileError('outside', rel);
  return abs;
}

const toRel = (root: string, abs: string) => relative(root, abs).split(sep).join('/');

/** Reads a text file. Line endings become "\n" for the editor; the original style and BOM are reported. */
export async function readText(root: string, rel: string): Promise<FileText> {
  const raw = await readFile(inside(root, rel), 'utf8');
  const bom = raw.startsWith(BOM);
  const body = bom ? raw.slice(1) : raw;
  const crlf = (body.match(/\r\n/g)?.length ?? 0);
  const lf = (body.match(/(?<!\r)\n/g)?.length ?? 0);
  return { text: body.replace(/\r\n?/g, '\n'), eol: crlf > lf ? 'crlf' : 'lf', bom };
}

/** Saves a text file with the given line endings and BOM (as it was read). */
export async function writeText(root: string, rel: string, file: FileText): Promise<void> {
  const body = file.eol === 'crlf' ? file.text.replace(/\n/g, '\r\n') : file.text;
  await writeFile(inside(root, rel), (file.bom ? BOM : '') + body, 'utf8');
}

// eslint-disable-next-line no-control-regex
const INVALID = /[<>:"/\\|?*\x00-\x1f]|^\.+$|^\s|\s$|[. ]$|^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i;

function checkName(name: string) {
  if (!name || INVALID.test(name)) throw new FileError('invalidName', name);
}

/** Extensions of the files that can be created: documents and YAML */
const NEW_FILE = /\.(md|markdown|txt|ya?ml)$/i;

/** Creates an empty file (".md" added when the name has no extension; only documents and YAML) or a folder in
 *  `dirRel`; returns its relative path. */
export async function create(root: string, dirRel: string, name: string, kind: 'file' | 'folder'): Promise<string> {
  name = name.trim();
  if (kind === 'file' && !NEW_FILE.test(name)) {
    if (/\.[a-z][a-z0-9]{0,7}$/i.test(name)) throw new FileError('badExtension', name);
    name += '.md';
  }
  checkName(name);
  const abs = inside(root, join(dirRel, name));
  if (existsSync(abs)) throw new FileError('exists', name);
  if (kind === 'folder') await mkdir(abs, { recursive: true });
  else {
    await mkdir(dirname(abs), { recursive: true });
    await writeFile(abs, '', { flag: 'wx' });
  }
  return toRel(root, abs);
}

/** Renames a file or folder in place; returns the new relative path. */
export async function renameEntry(root: string, rel: string, newName: string): Promise<string> {
  newName = newName.trim();
  checkName(newName);
  const from = inside(root, rel);
  const to = inside(root, join(dirname(rel), newName));
  if (from === to) return rel;
  // a change of case only is allowed on Windows (same file for the file system)
  if (existsSync(to) && from.toLowerCase() !== to.toLowerCase()) throw new FileError('exists', newName);
  await rename(from, to);
  return toRel(root, to);
}

/** Moves a file or folder to the recycle bin. */
export async function trash(root: string, rel: string): Promise<void> {
  const abs = inside(root, rel);
  if (!existsSync(abs)) throw new FileError('notFound', rel);
  await shell.trashItem(abs);
}

export async function exists(root: string, rel: string): Promise<boolean> {
  try {
    await stat(inside(root, rel));
    return true;
  } catch {
    return false;
  }
}

/**
 * Watches the workspace folder. Changes are collected for a short time and reported together, as paths relative
 * to the root; hidden folders and node_modules are ignored.
 */
export class Watcher {
  private w: FSWatcher | null = null;
  private pending = new Set<string>();
  private timer: NodeJS.Timeout | null = null;

  constructor(private root: string, private onChange: (paths: string[]) => void) {
    try {
      this.w = watch(root, { recursive: true }, (_event, name) => {
        if (!name) return;
        const rel = String(name).split(sep).join('/');
        if (rel.split('/').some((seg) => seg.startsWith('.') || seg === 'node_modules')) return;
        this.pending.add(rel);
        if (this.timer) clearTimeout(this.timer);
        this.timer = setTimeout(() => this.flush(), 250);
      });
      this.w.on('error', () => this.close());
    } catch {
      this.w = null;   // watching not available (network drive, ...): the Reload button still works
    }
  }

  private flush() {
    const paths = [...this.pending];
    this.pending.clear();
    this.timer = null;
    if (paths.length) this.onChange(paths);
  }

  close() {
    if (this.timer) clearTimeout(this.timer);
    this.w?.close();
    this.w = null;
  }
}

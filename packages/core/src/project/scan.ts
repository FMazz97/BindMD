// Markdown files of a project: default order (README first, then files, then sub-folders, natural sort at every
// level) and expansion of the "files" list with * and ** patterns.
import { existsSync, statSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import picomatch from 'picomatch';
import type { Warning } from '../types.js';

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
export const naturalCompare = (a: string, b: string) => collator.compare(a, b);

const SKIP_DIRS = new Set(['node_modules']);
const FIRST = ['readme.md', 'leggimi.md', 'index.md', 'indice.md'];

export const isMarkdown = (name: string) => /\.md$/i.test(name);
/** Plain text files: read as Markdown, but without markdownlint checks and never in the default file list */
export const isPlainText = (name: string) => /\.txt$/i.test(name);
/** Files BindMD opens and converts: Markdown and plain text */
export const isDocument = (name: string) => isMarkdown(name) || isPlainText(name);

/** gitignore-like matcher: patterns without "/" match a name at any depth; a trailing "/" matches folders only. */
export function makeExcluder(patterns: string[]): (rel: string, isDir: boolean) => boolean {
  const rules = patterns
    .map((p) => p.trim())
    .filter((p) => p && !p.startsWith('#'))
    .map((p) => {
      const dirOnly = p.endsWith('/');
      let pat = p.replace(/^\/|\/$/g, '');
      if (!p.replace(/\/$/, '').includes('/')) pat = `**/${pat}`;
      const m = picomatch(pat, { dot: true, nocase: true });
      const mInside = picomatch(`${pat}/**`, { dot: true, nocase: true });
      return { dirOnly, m, mInside };
    });
  return (rel, isDir) => rules.some((r) => (r.m(rel) && (!r.dirOnly || isDir)) || r.mInside(rel));
}

/** All Markdown files under root in the default order (relative paths with "/"). */
export async function scanMarkdown(root: string, exclude: string[] = []): Promise<string[]> {
  const excluded = makeExcluder(exclude);
  const out: string[] = [];
  const walk = async (dir: string, rel: string) => {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    const files: string[] = [];
    const dirs: string[] = [];
    for (const e of entries) {
      if (e.name.startsWith('.')) continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name) && !excluded(r, true)) dirs.push(e.name);
      } else if (e.isFile() && isMarkdown(e.name) && !excluded(r, false)) {
        files.push(e.name);
      }
    }
    files.sort((a, b) => {
      const fa = FIRST.indexOf(a.toLowerCase());
      const fb = FIRST.indexOf(b.toLowerCase());
      if (fa !== fb) return (fa < 0 ? 99 : fa) - (fb < 0 ? 99 : fb);
      return naturalCompare(a, b);
    });
    for (const f of files) out.push(rel ? `${rel}/${f}` : f);
    dirs.sort(naturalCompare);
    for (const d of dirs) await walk(join(dir, d), rel ? `${rel}/${d}` : d);
  };
  await walk(root, '');
  return out;
}

const hasGlob = (p: string) => /[*?[\]{}]/.test(p);

/**
 * Expands the "files" list: plain paths are taken as they are, patterns are matched against every Markdown file
 * of the project and sorted naturally by path. Duplicates are dropped; only .md files are kept.
 */
export async function expandFiles(root: string, patterns: string[], exclude: string[], warnings: Warning[]): Promise<string[]> {
  const excluded = makeExcluder(exclude);
  let all: string[] | null = null;
  const out: string[] = [];
  const add = (f: string) => { if (!out.includes(f) && !excluded(f, false)) out.push(f); };
  for (const raw of patterns) {
    const p = raw.trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\//, '');
    if (!p) continue;
    if (hasGlob(p)) {
      all ??= await scanMarkdown(root, []);
      const m = picomatch(p, { dot: false, nocase: true });
      const hits = all.filter((f) => m(f)).sort(naturalCompare);
      if (!hits.length) warnings.push({ source: 'project', severity: 'warning', code: 'filesNoMatch', args: [raw], message: `"files": no Markdown file matches "${raw}"` });
      hits.forEach(add);
    } else {
      const abs = join(root, p);
      if (!isDocument(p)) {
        warnings.push({ source: 'project', severity: 'warning', code: 'filesNotMarkdown', args: [raw], message: `"files": "${raw}" is not a Markdown (.md) or text (.txt) file; ignored` });
      } else if (!existsSync(abs) || !statSync(abs).isFile()) {
        warnings.push({ source: 'project', severity: 'warning', code: 'filesNotFound', args: [raw], message: `"files": "${raw}" not found` });
      } else {
        add(p);
      }
    }
  }
  return out;
}

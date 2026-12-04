// Link check of a Markdown text: relative links to files that do not exist, anchors (#title) that no heading has,
// images that do not exist, links to Markdown files that are not in the PDF (they become plain text there).
// Web and mail addresses are not checked (no network). Code (fenced blocks, `spans`) and HTML comments are skipped.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, sep } from 'node:path';
import type { Warning } from '../types.js';

/**
 * Lines of the text with code and HTML comments replaced by spaces (same lengths, so the columns stay right).
 * With `keepComments` the comments stay (the lint markers are comments), only the code goes.
 */
export function maskedLines(md: string, keepComments = false): string[] {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  let fence: string | null = null;
  let comment = false;
  return lines.map((line) => {
    if (fence) {
      if (new RegExp(`^\\s{0,3}${fence[0] === '`' ? '`' : '~'}{${fence.length},}\\s*$`).test(line)) fence = null;
      return ' '.repeat(line.length);
    }
    if (!comment) {
      const f = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
      if (f) { fence = f[1]; return ' '.repeat(line.length); }
    }
    let out = '';
    let i = 0;
    while (i < line.length) {
      if (comment) {
        const end = line.indexOf('-->', i);
        if (end < 0) { out += keepComments ? line.slice(i) : ' '.repeat(line.length - i); i = line.length; break; }
        out += keepComments ? line.slice(i, end + 3) : ' '.repeat(end + 3 - i);
        i = end + 3;
        comment = false;
        continue;
      }
      const open = line.indexOf('<!--', i);
      const tick = line.indexOf('`', i);
      if (open < 0 && tick < 0) { out += line.slice(i); break; }
      if (tick >= 0 && (open < 0 || tick < open)) {
        // code span: as many backticks to close as to open
        const run = /^`+/.exec(line.slice(tick))![0];
        const close = line.indexOf(run, tick + run.length);
        if (close < 0) { out += line.slice(i, tick + run.length); i = tick + run.length; continue; }
        out += line.slice(i, tick) + ' '.repeat(close + run.length - tick);
        i = close + run.length;
      } else {
        out += line.slice(i, open);
        i = open;
        comment = true;
      }
    }
    return out;
  });
}

/** Text of a heading as Pandoc sees it, for its identifier: no Markdown marks, links reduced to their text. */
function headingText(raw: string): string {
  return raw
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/[`*~]/g, '')
    .replace(/(^|[^\p{L}\p{N}])_+|_+(?=[^\p{L}\p{N}]|$)/gu, '$1');
}

/** Identifier of a heading, as Pandoc (gfm_auto_identifiers) and GitHub make it. */
export function headingSlug(text: string): string {
  return headingText(text).trim().toLowerCase().replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, '').replace(/\s/g, '-');
}

/** Anchors of a Markdown text: heading identifiers (duplicates get -1, -2, ...) and id/name attributes of HTML. */
export function anchorsOf(md: string): Set<string> {
  const out = new Set<string>();
  const count = new Map<string, number>();
  const add = (slug: string) => {
    const n = count.get(slug) ?? 0;
    count.set(slug, n + 1);
    out.add(n ? `${slug}-${n}` : slug);
  };
  const lines = maskedLines(md);
  const raw = md.replace(/\r\n/g, '\n').split('\n');
  lines.forEach((line, i) => {
    const atx = /^\s{0,3}#{1,6}\s+(.*?)(?:\s+#+)?\s*$/.exec(line);
    if (atx) { add(headingSlug(raw[i].replace(/^\s{0,3}#{1,6}\s+/, '').replace(/\s+#+\s*$/, ''))); return; }
    // setext heading: a text line underlined with === or ---
    const prev = i > 0 ? lines[i - 1] : '';
    if (/^\s{0,3}(=+|-+)\s*$/.test(line) && prev.trim() && !/^\s{0,3}([-*+>]|\d+[.)]|#)/.test(prev) && !prev.includes('|')) {
      add(headingSlug(raw[i - 1]));
    }
  });
  for (const m of md.matchAll(/\b(?:id|name)\s*=\s*["']([^"']+)["']/g)) out.add(m[1]);
  return out;
}

export interface LinkContext {
  /** Absolute project root */
  root: string;
  /** Path of the file, relative to the root ("/" separators) */
  file: string;
  /** Files included in the PDF (null when the file is opened on its own) */
  exported: Set<string> | null;
  /** Text of another Markdown file of the project (open in the editor, or on disk); null if unreadable */
  readText?: (rel: string) => string | null;
}

const LINK_RE = /(!?)\[((?:[^[\]\\]|\\.|\[[^\]]*\])*)\]\(\s*(<[^>]*>|[^\s)]+(?:\([^)\s]*\)[^\s)]*)*)(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)/g;
const REF_DEF_RE = /^(\s{0,3}\[[^\]]+\]:\s*)(<[^>]*>|\S+)/;

/** Warnings about the links and images of one text. */
export function checkLinks(text: string, ctx: LinkContext): Warning[] {
  const out: Warning[] = [];
  const lines = maskedLines(text);
  let ownAnchors: Set<string> | null = null;
  const anchorCache = new Map<string, Set<string> | null>();
  const anchorsOfFile = (rel: string): Set<string> | null => {
    if (!anchorCache.has(rel)) {
      let t = ctx.readText?.(rel) ?? null;
      if (t === null) { try { t = readFileSync(join(ctx.root, rel), 'utf8'); } catch { t = null; } }
      anchorCache.set(rel, t === null ? null : anchorsOf(t));
    }
    return anchorCache.get(rel)!;
  };
  const toRel = (abs: string) => relative(ctx.root, abs).split(sep).join('/');

  const check = (target: string, image: boolean, line: number, column: number) => {
    let t = target.trim().replace(/^<|>$/g, '');
    if (!t || /^[a-z][a-z0-9+.-]*:/i.test(t)) return;   // web, mail, ... addresses
    const at = (code: string, severity: Warning['severity'], args: (string | number)[], message: string) =>
      out.push({ source: 'links', severity, file: ctx.file, line, column, length: target.length, code, args, message });
    const hash = t.indexOf('#');
    const frag = hash >= 0 ? decodeURIComponent(t.slice(hash + 1)) : '';
    t = hash >= 0 ? t.slice(0, hash) : t;
    if (!t) {
      // anchor in the same file
      ownAnchors ??= anchorsOf(text);
      if (frag && !ownAnchors.has(frag)) at('linkAnchorMissing', 'warning', [frag, ctx.file], `link to "#${frag}": no heading with this anchor in ${ctx.file}`);
      return;
    }
    let path: string;
    try { path = decodeURIComponent(t.split('?')[0]); } catch { path = t; }
    const abs = path.startsWith('/') ? join(ctx.root, path) : isAbsolute(path) ? path : join(ctx.root, dirname(ctx.file), path);
    if (!existsSync(abs)) {
      if (image) at('imageMissing', 'warning', [path], `image not found: ${path}`);
      else at('linkFileMissing', 'warning', [path], `link to a file that does not exist: ${path}`);
      return;
    }
    if (image || !/\.md$/i.test(abs) || statSync(abs).isDirectory()) return;
    const rel = toRel(abs);
    if (ctx.exported && !rel.startsWith('..') && !ctx.exported.has(rel)) {
      at('linkNotExported', 'info', [rel], `link to ${rel}, which is not in the PDF: it becomes plain text`);
    }
    if (frag) {
      const anchors = anchorsOfFile(rel);
      if (anchors && !anchors.has(frag)) at('linkAnchorMissing', 'warning', [frag, rel], `link to "${rel}#${frag}": no heading with this anchor`);
    }
  };

  lines.forEach((line, i) => {
    const def = REF_DEF_RE.exec(line);
    if (def) { check(def[2], false, i + 1, def[1].length + 1); return; }
    for (const m of line.matchAll(LINK_RE)) {
      const targetAt = m[0].lastIndexOf(m[3]);
      check(m[3], m[1] === '!', i + 1, (m.index ?? 0) + targetAt + 1);
    }
  });
  return out;
}

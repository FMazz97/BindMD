// Warnings of the files of a project (design 5.5, phase 5): markdownlint (when enabled in the app), blank lines of the
// <details> sections, and links (unless turned off in the app settings).
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Project, Warning } from '../types.js';
import { checkConflicts } from './conflicts.js';
import { checkDetails } from './details.js';
import { checkLinks } from './links.js';
import { lintMarkdown, readMarkdownlintFile } from './lint.js';
import { isPlainText } from '../project/scan.js';

export interface CheckOptions {
  /** markdownlint warnings (app setting "markdownlint") */
  markdownlint: boolean;
  /** Warnings about links and images (app setting, default on) */
  links?: boolean;
  /** Rules turned on or off in the app settings */
  appRules?: Record<string, boolean>;
  /** Text of a file open in the editor, used instead of the disk (unsaved changes) */
  readText?: (rel: string) => string | null;
}

/** Warnings of one file of the project, from its current text. */
export function checkFile(project: Project, rel: string, text: string, opts: CheckOptions, fileRules = readMarkdownlintFile(project.root)): Warning[] {
  const c = project.config;
  const out: Warning[] = [];
  // plain text files (.txt) are read as Markdown but not held to its style rules
  if (opts.markdownlint && !isPlainText(rel)) {
    out.push(...lintMarkdown(text, rel, { rules: c.lint.rules, fileRules, appRules: opts.appRules, markers: { start: c.lint.start, stop: c.lint.stop } }));
  }
  // blank lines of the <details> sections: they change what the PDF shows, so they are checked even without markdownlint
  out.push(...checkDetails(text, rel));
  // conflicts left by a merge: both versions would be printed
  out.push(...checkConflicts(text, rel));
  if (opts.links !== false) {
    out.push(...checkLinks(text, {
      root: project.root, file: rel, exported: project.singleFile ? null : new Set(project.files), readText: opts.readText,
    }));
  }
  return out.sort((a, b) => (a.line ?? 0) - (b.line ?? 0) || (a.column ?? 0) - (b.column ?? 0));
}

/** Warnings of every file of the project (texts from the disk, or from `readText`). */
export async function checkProject(project: Project, opts: CheckOptions): Promise<Warning[]> {
  const warnings: Warning[] = [];
  const fileRules = readMarkdownlintFile(project.root, warnings);
  for (const rel of project.files) {
    let text = opts.readText?.(rel) ?? null;
    if (text === null) {
      try { text = await readFile(join(project.root, rel), 'utf8'); } catch { continue; }
    }
    warnings.push(...checkFile(project, rel, text, opts, fileRules));
  }
  return warnings;
}

/** Kind of a warning for "Fix all": its markdownlint rule, else its code (blank lines of <details>, ...) */
export const fixKind = (w: Warning): string => w.rule ?? w.code ?? '';

/**
 * "Fix all": the fixes of the warnings of the kinds chosen, applied to the text of one file, in a few passes (a fix may
 * make another necessary, e.g. blank lines, then too many blank lines). A fix is applied only to the line it was
 * computed on, one per line and pass. Returns the new text (same line endings) and how many fixes were applied.
 */
export function fixFile(project: Project, rel: string, text: string, kinds: Set<string>, opts: CheckOptions): { text: string; fixed: number } {
  const crlf = text.includes('\r\n');
  let md = crlf ? text.replace(/\r\n/g, '\n') : text;
  let fixed = 0;
  for (let pass = 0; pass < 10; pass++) {
    const found = checkFile(project, rel, md, { ...opts, links: false }).filter((w) => w.fix && kinds.has(fixKind(w)));
    const lines = md.split('\n');
    const done = new Set<number>();
    let n = 0;
    // from the bottom: a removed or added line moves only the lines below, already done
    for (const w of found.sort((a, b) => b.fix!.line - a.fix!.line)) {
      const f = w.fix!;
      if (done.has(f.line) || lines[f.line - 1] !== f.expect) continue;
      done.add(f.line);
      if (f.text === null) lines.splice(f.line - 1, 1);
      else lines.splice(f.line - 1, 1, ...f.text.split('\n'));
      n++;
    }
    if (!n) break;
    fixed += n;
    md = lines.join('\n');
  }
  return { text: crlf ? md.replace(/\n/g, '\r\n') : md, fixed };
}

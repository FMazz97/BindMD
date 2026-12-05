// Warnings of the files of a project (design 5.5, phase 5): markdownlint (when enabled in the app), blank lines of the
// <details> sections, and links (when links.check is on in the configuration).
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Project, Warning } from '../types.js';
import { checkDetails } from './details.js';
import { checkLinks } from './links.js';
import { lintMarkdown, readMarkdownlintFile } from './lint.js';
import { isPlainText } from '../project/scan.js';

export interface CheckOptions {
  /** markdownlint warnings (app setting "markdownlint") */
  markdownlint: boolean;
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
  if (c.links.check) {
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

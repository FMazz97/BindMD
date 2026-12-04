// Automatic formatting of a Markdown text (Alt+Shift+F in the editor): the markdownlint violations that have a
// mechanical fix (blank lines around headings, lists, code blocks and tables, spaces, final newline, table pipes,
// list markers, emphasis markers, ...) are fixed. Rules whose fix would change the words of the text are left out.
// Lines between the lint markers (START_no_lint / STOP_no_lint) are not touched.
import { applyFixes, type Configuration, type LintError } from 'markdownlint';
import { lint } from 'markdownlint/sync';

/** Rule settings for formatting, before the project's own `lint.rules` */
export const FORMAT_RULES: Configuration = {
  default: true,
  MD004: { style: 'dash' },                 // bullet lists with "-"
  MD010: { code_blocks: false },            // tabs in code blocks are content
  MD013: false,                             // line length: no fix
  MD033: false,                             // inline HTML is allowed (the <!--bindmd block, <br>, ...)
  MD041: false,                             // the first line may be the <!--bindmd block
  MD049: { style: 'underscore' },           // _italic_, as the toolbar writes it
  MD050: { style: 'asterisk' },             // **bold**, as the toolbar writes it
  MD060: { style: 'compact' },              // | a | b | and | --- | --- |
};

/** Rules never fixed automatically: their fix changes words, links or removes text */
const CONTENT_RULES = new Set(['MD026', 'MD044', 'MD051', 'MD053']);

export interface FormatOptions {
  /** markdownlint rules of the project configuration (lint.rules), over FORMAT_RULES */
  rules?: Record<string, unknown>;
  /** Markers of the zones not to lint */
  zone?: { start: string; stop: string };
}

/** Line numbers (1-based) inside the no-lint zones, marker lines included. */
function zoneLines(lines: string[], zone?: { start: string; stop: string }): Set<number> {
  const out = new Set<number>();
  if (!zone?.start || !zone.stop) return out;
  let inside = false;
  lines.forEach((l, i) => {
    if (l.includes(zone.start)) inside = true;
    if (inside) out.add(i + 1);
    if (l.includes(zone.stop)) inside = false;
  });
  return out;
}

/** Formats a Markdown text; the result uses the same line endings. */
export function formatMarkdown(text: string, opts: FormatOptions = {}): string {
  const crlf = text.includes('\r\n');
  let md = crlf ? text.replace(/\r\n/g, '\n') : text;
  const config = { ...FORMAT_RULES, ...(opts.rules as Configuration | undefined) } as Configuration;
  // a fix can make another one necessary (e.g. blank lines, then too many blank lines): a few passes
  for (let pass = 0; pass < 5; pass++) {
    const skip = zoneLines(md.split('\n'), opts.zone);
    const errors = (lint({ strings: { doc: md }, config, handleRuleFailures: true }).doc ?? [])
      .filter((e: LintError) => e.fixInfo && !CONTENT_RULES.has(e.ruleNames[0]) && !skip.has(e.fixInfo.lineNumber ?? e.lineNumber));
    if (!errors.length) break;
    const next = applyFixes(md, errors);
    if (next === md) break;
    md = next;
  }
  return crlf ? md.replace(/\n/g, '\r\n') : md;
}

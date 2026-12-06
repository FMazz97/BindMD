// Automatic formatting of a Markdown text (Alt+Shift+F in the editor): the markdownlint violations that have a
// mechanical fix (blank lines around headings, lists, code blocks and tables, spaces, final newline, table pipes,
// list markers, emphasis markers, ...) are fixed. Rules whose fix would change the words of the text are left out.
// Between the lint markers (START_no_lint / STOP_no_lint) the rules they name (all, if none) are not fixed.
import { applyFixes, type Configuration, type LintError } from 'markdownlint';
import { lint } from 'markdownlint/sync';
import { convertMarkers, translateMarkers, withAppRules, type LintMarkers } from './markers.js';

/** Rule settings for formatting, before the project's own `lint.rules` */
export const FORMAT_RULES: Configuration = {
  default: true,
  MD004: { style: 'dash' },                 // bullet lists with "-"
  MD010: { code_blocks: false },            // tabs in code blocks are content
  MD013: false,                             // line length: no fix
  MD033: false,                             // inline HTML is allowed (the <!--bindmd block, <br>, ...)
  MD049: { style: 'underscore' },           // _italic_, as the toolbar writes it
  MD050: { style: 'asterisk' },             // **bold**, as the toolbar writes it
  MD060: { style: 'compact' },              // | a | b | and | --- | --- |
};

/** Rules never fixed automatically: their fix changes words, links or removes text; spaces inside code spans (MD038) are often meant */
const CONTENT_RULES = new Set(['MD026', 'MD038', 'MD044', 'MD051', 'MD053']);

export interface FormatOptions {
  /** markdownlint rules of the project configuration (lint.rules), over FORMAT_RULES */
  rules?: Record<string, unknown>;
  /** Rules of the project's .markdownlint file (below lint.rules) */
  fileRules?: Record<string, unknown>;
  /** Rules turned on or off in the app settings (below the project's files) */
  appRules?: Record<string, boolean>;
  /** START/STOP_no_lint markers: the rules they turn off are not fixed between them */
  markers?: LintMarkers;
  /** Form the marker comments are rewritten in (the style chosen in the settings); omitted = left as they are */
  writeMarkers?: LintMarkers;
}

/** Formats a Markdown text; the result uses the same line endings. */
export function formatMarkdown(text: string, opts: FormatOptions = {}): string {
  const crlf = text.includes('\r\n');
  let md = crlf ? text.replace(/\r\n/g, '\n') : text;
  if (opts.writeMarkers) md = convertMarkers(md, opts.writeMarkers, opts.markers);
  const config = { ...withAppRules(FORMAT_RULES, opts.appRules), ...(opts.fileRules as Configuration | undefined), ...(opts.rules as Configuration | undefined) } as Configuration;
  // a fix can make another one necessary (e.g. blank lines, then too many blank lines): a few passes
  for (let pass = 0; pass < 5; pass++) {
    const { text: translated, markerLines } = translateMarkers(md, opts.markers, config);
    const errors = (lint({ strings: { doc: translated }, config, handleRuleFailures: true }).doc ?? [])
      .filter((e: LintError) => e.fixInfo && !CONTENT_RULES.has(e.ruleNames[0]) && !markerLines.has(e.fixInfo.lineNumber ?? e.lineNumber));
    if (!errors.length) break;
    // same line numbers: the fixes apply to the text as it is written
    const next = applyFixes(md, errors);
    if (next === md) break;
    md = next;
  }
  return crlf ? md.replace(/\n/g, '\r\n') : md;
}

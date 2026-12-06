// markdownlint warnings of a Markdown text: same rule set as the automatic formatting (format.ts), the project's
// .markdownlint.json/.yaml, then lint.rules of the BindMD configuration. The START/STOP_no_lint markers become
// markdownlint-disable/enable comments without moving any line. Each warning that markdownlint can fix carries the
// new text of the line, applied by the interface ("Fix").
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyFix, applyFixes, type Configuration, type LintError } from 'markdownlint';
import { lint } from 'markdownlint/sync';
import { parse as parseYaml } from 'yaml';
import type { Warning } from '../types.js';
import { FORMAT_RULES } from './format.js';
import { ALL_RULES, BINDMD_MARKERS, convertMarkers, knownMarkers, markerComment, MARKER_STYLES, NATIVE_MARKERS, ruleOn, translateMarkers, withAppRules, writeMarkers, type LintMarkers, type MarkerStyle } from './markers.js';

export { ALL_RULES, BINDMD_MARKERS, convertMarkers, knownMarkers, markerComment, MARKER_STYLES, NATIVE_MARKERS, ruleOn, translateMarkers, writeMarkers, type LintMarkers, type MarkerStyle };

export interface LintOptions {
  /** lint.rules of the configuration */
  rules?: Record<string, unknown>;
  /** Rules of the project's .markdownlint file (below lint.rules) */
  fileRules?: Record<string, unknown>;
  /** Rules turned on or off in the app settings (below the project's files) */
  appRules?: Record<string, boolean>;
  markers?: LintMarkers;
}

/** Rules always off for the warnings: line length (no fix, prose), link fragments (checked by links.ts, across files too) */
const WARNING_RULES: Configuration = { MD013: false, MD051: false };

/** Rules that report the two markers of one emphasis as two errors */
const PAIRED_RULES = new Set(['MD049', 'MD050']);

const MARKDOWNLINT_FILES = ['.markdownlint.json', '.markdownlint.jsonc', '.markdownlint.yaml', '.markdownlint.yml'];

/** Rules of the project's .markdownlint file, if there is one (comments of .jsonc are removed). */
export function readMarkdownlintFile(root: string, warnings?: Warning[]): Record<string, unknown> | undefined {
  for (const name of MARKDOWNLINT_FILES) {
    const p = join(root, name);
    if (!existsSync(p)) continue;
    try {
      let text = readFileSync(p, 'utf8');
      if (name.endsWith('.jsonc')) text = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      const data = parseYaml(text);   // YAML reads JSON as well
      if (data && typeof data === 'object' && !Array.isArray(data)) return data as Record<string, unknown>;
    } catch (e) {
      warnings?.push({ source: 'lint', severity: 'warning', file: name, code: 'markdownlintFile', args: [name, (e as Error).message], message: `${name} not read: ${(e as Error).message}` });
    }
    return undefined;
  }
  return undefined;
}

/** The rule set used for the warnings. */
export function lintConfig(opts: LintOptions = {}): Configuration {
  const base = withAppRules({ ...FORMAT_RULES, ...WARNING_RULES }, opts.appRules);
  return { ...base, ...(opts.fileRules as Configuration), ...(opts.rules as Configuration) } as Configuration;
}

/** Default on / off of every rule for the warnings (settings: "Restore defaults"). */
export function defaultLintRules(): Record<string, boolean> {
  const c = lintConfig();
  return Object.fromEntries(ALL_RULES.map((r) => [r, ruleOn(c, r)]));
}

/** markdownlint warnings of one text (`file` = its path relative to the root, for the warnings). */
export function lintMarkdown(text: string, file: string | undefined, opts: LintOptions = {}): Warning[] {
  const md = text.replace(/\r\n/g, '\n');
  const lines = md.split('\n');
  const config = lintConfig(opts);
  const { text: translated, markerLines } = translateMarkers(md, opts.markers, config);
  const errors = lint({ strings: { doc: translated }, config, handleRuleFailures: true }).doc ?? [];
  // the two markers of one emphasis (MD049, MD050) are two errors of markdownlint: one warning, fixed together
  // (fixing one marker alone would leave *text_). Each emphasis of the line is its own warning.
  const groupOf = new Map<LintError, LintError[]>();
  const pairs = new Map<string, LintError[]>();
  for (const e of errors) {
    if (PAIRED_RULES.has(e.ruleNames[0]) && e.errorRange && e.fixInfo) {
      const key = `${e.ruleNames[0]}:${e.lineNumber}`;
      pairs.set(key, [...(pairs.get(key) ?? []), e]);
    } else {
      groupOf.set(e, [e]);
    }
  }
  for (const list of pairs.values()) {
    list.sort((a, b) => a.errorRange![0] - b.errorRange![0]);
    for (let i = 0; i < list.length; i += 2) {
      const pair = list.slice(i, i + 2);
      for (const e of pair) groupOf.set(e, pair);
    }
  }
  const fixedLine = (group: LintError[], expect: string): string => {
    if (group.length < 2) return applyFix(expect, group[0].fixInfo!, '\n') as string;
    return applyFixes(expect, group.map((g) => ({ ...g, lineNumber: 1, fixInfo: { ...g.fixInfo!, lineNumber: 1 } })));
  };
  const spanOf = (group: LintError[]): [number, number] | null => {
    const ranges = group.filter((g) => g.errorRange).map((g) => g.errorRange!);
    if (!ranges.length) return null;
    const from = Math.min(...ranges.map((r) => r[0]));
    const to = Math.max(...ranges.map((r) => r[0] + r[1]));
    return [from, to - from];
  };
  const shown = errors.filter((e) => groupOf.get(e)![0] === e);
  return shown.map((e) => {
    const [rule, alias] = e.ruleNames;
    const detail = e.errorDetail ? ` [${e.errorDetail}]` : '';
    const w: Warning = {
      source: 'lint', severity: 'warning', file, line: e.lineNumber, rule,
      code: 'lint', args: [e.errorDetail ?? ''],
      message: `${rule}/${alias}: ${e.ruleDescription}${detail}`,
    };
    const group = groupOf.get(e)!;
    const span = spanOf(group);
    if (span) { w.column = span[0]; w.length = span[1]; }
    const fixLine = e.fixInfo ? (e.fixInfo.lineNumber ?? e.lineNumber) : 0;
    // fixes on the lines of the markers would be computed on the translated text: left out
    if (e.fixInfo && fixLine >= 1 && fixLine <= lines.length && !markerLines.has(fixLine)) {
      const expect = lines[fixLine - 1];
      w.fix = { line: fixLine, text: fixedLine(group, expect), expect };
    }
    return w;
  });
}

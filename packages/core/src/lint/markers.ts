// START/STOP_no_lint markers of the text, translated for markdownlint, and the rule set helpers they need.
import type { Configuration } from 'markdownlint';
import { maskedLines } from './links.js';

export interface LintMarkers { start: string; stop: string }

/** BindMD's own markers: always recognized, whatever the configuration says */
export const BINDMD_MARKERS: LintMarkers = { start: 'START_no_lint', stop: 'STOP_no_lint' };
/** markdownlint's own comments (read by markdownlint itself, in VS Code too) */
export const NATIVE_MARKERS: LintMarkers = { start: 'markdownlint-disable', stop: 'markdownlint-enable' };

/** Markers that "Turn off" writes: markdownlint comments (default), BindMD's START/STOP, or those of lint.start/stop */
export type MarkerStyle = 'markdownlint' | 'bindmd' | 'custom';
export const MARKER_STYLES: MarkerStyle[] = ['markdownlint', 'bindmd', 'custom'];

/** The markers written for a style; "custom" without its own markers (or with BindMD's) is "bindmd". */
export function writeMarkers(style: MarkerStyle, custom: LintMarkers): LintMarkers {
  if (style === 'markdownlint') return NATIVE_MARKERS;
  if (style === 'custom' && custom.start && custom.stop) return { start: custom.start, stop: custom.stop };
  return BINDMD_MARKERS;
}

/** Every pair recognized in the text: BindMD's, the custom one if different, markdownlint's. */
export function knownMarkers(custom?: LintMarkers): LintMarkers[] {
  const out = [BINDMD_MARKERS];
  if (custom?.start && custom.stop && (custom.start !== BINDMD_MARKERS.start || custom.stop !== BINDMD_MARKERS.stop)) out.push({ ...custom });
  out.push(NATIVE_MARKERS);
  return out;
}

/** The markdownlint rules (0.42) */
export const ALL_RULES = [
  'MD001', 'MD003', 'MD004', 'MD005', 'MD007', 'MD009', 'MD010', 'MD011', 'MD012', 'MD013', 'MD014', 'MD018', 'MD019',
  'MD020', 'MD021', 'MD022', 'MD023', 'MD024', 'MD025', 'MD026', 'MD027', 'MD028', 'MD029', 'MD030', 'MD031', 'MD032',
  'MD033', 'MD034', 'MD035', 'MD036', 'MD037', 'MD038', 'MD039', 'MD040', 'MD041', 'MD042', 'MD043', 'MD044', 'MD045',
  'MD046', 'MD047', 'MD048', 'MD049', 'MD050', 'MD051', 'MD052', 'MD053', 'MD054', 'MD055', 'MD056', 'MD058', 'MD059',
  'MD060',
];

/** Whether a rule is on in a rule set (aliases of the rule set are not considered). */
export function ruleOn(config: Configuration, rule: string): boolean {
  const v = (config as Record<string, unknown>)[rule];
  if (v === undefined) return (config as Record<string, unknown>).default !== false;
  return v !== false;
}

/**
 * Rule set with the app's choices (settings, on / off per rule) between the defaults and the project's files:
 * a rule turned on keeps the options of the defaults (e.g. MD004 style "dash").
 */
export function withAppRules(base: Configuration, app?: Record<string, boolean>): Configuration {
  if (!app) return base;
  const out = { ...base } as Record<string, unknown>;
  for (const [rule, on] of Object.entries(app)) {
    if (!on) out[rule] = false;
    else if (!ruleOn(base, rule)) out[rule] = true;
  }
  return out as Configuration;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Text with the START/STOP markers turned into markdownlint comments ("<!--START_no_lint MD033-->" becomes
 * "<!-- markdownlint-disable MD033 -->"), and the numbers (1-based) of the lines that hold a marker. Recognized:
 * BindMD's START_no_lint / STOP_no_lint always, the markers of the configuration (`markers`) if different, and
 * markdownlint's own comments. STOP and "markdownlint-enable" turn back on only the rules that are on in `config`: a
 * plain "markdownlint-enable" would turn on rules that are off by default (MD013, MD033, ...). Markers written inside
 * code (`spans`, fenced blocks) are text, not markers.
 */
export function translateMarkers(text: string, markers?: LintMarkers, config?: Configuration): { text: string; markerLines: Set<number> } {
  const markerLines = new Set<number>();
  const pairs = knownMarkers(markers);
  const re = (names: string[]) => new RegExp(`<!--\\s*(?:${names.map(escapeRe).join('|')})((?:[\\s,]+[A-Za-z0-9-]+)*)\\s*-->`, 'g');
  const start = re(pairs.map((p) => p.start));
  const stop = re(pairs.map((p) => p.stop));
  const names = (rules: string) => rules.split(/[\s,]+/).filter(Boolean);
  const disable = (_m: string, rules: string) => `<!-- markdownlint-disable${names(rules).map((r) => ' ' + r).join('')} -->`;
  const enable = (_m: string, rules: string) => {
    const listed = names(rules);
    if (!config) return `<!-- markdownlint-enable${listed.map((r) => ' ' + r).join('')} -->`;
    const back = (listed.length ? listed : ALL_RULES).filter((r) => !/^MD\d+$/i.test(r) || ruleOn(config, r.toUpperCase()));
    return back.length ? `<!-- markdownlint-enable ${back.join(' ')} -->` : '<!-- -->';
  };
  const masked = maskedLines(text, true);
  const lines = text.split('\n').map((line, i) => {
    // positions of the markers in the line without its code, replaced in the line itself (from the end)
    const found: { at: number; len: number; by: string }[] = [];
    for (const [re, by] of [[start, disable], [stop, enable]] as const) {
      for (const m of (masked[i] ?? '').matchAll(re)) found.push({ at: m.index!, len: m[0].length, by: by(m[0], m[1]) });
    }
    if (!found.length) return line;
    markerLines.add(i + 1);
    let out = line;
    for (const f of found.sort((a, b) => b.at - a.at)) out = out.slice(0, f.at) + f.by + out.slice(f.at + f.len);
    return out;
  });
  return { text: lines.join('\n'), markerLines };
}

/** A marker comment as BindMD writes it: markdownlint's own with spaces inside, the others without. */
export function markerComment(name: string, rules: string[]): string {
  const body = [name, ...rules].join(' ');
  return name.startsWith('markdownlint-') ? `<!-- ${body} -->` : `<!--${body}-->`;
}

/**
 * Text with every marker comment of the known forms (BindMD, `custom`, markdownlint) rewritten in the form `to`,
 * rules kept ("Format" turns the markers into the style chosen in the settings). A marker without rules means all of
 * them in every form, so the meaning does not change. Markers inside code are text and stay.
 */
export function convertMarkers(text: string, to: LintMarkers, custom?: LintMarkers): string {
  const pairs = knownMarkers(custom);
  const re = (names: string[]) => new RegExp(`<!--\\s*(${names.map(escapeRe).join('|')})((?:[\\s,]+[A-Za-z0-9-]+)*)\\s*-->`, 'g');
  const start = re(pairs.map((p) => p.start));
  const stop = re(pairs.map((p) => p.stop));
  const rules = (s: string) => s.split(/[\s,]+/).filter(Boolean);
  const masked = maskedLines(text, true);
  return text.split('\n').map((line, i) => {
    const found: { at: number; len: number; by: string }[] = [];
    for (const [r, name] of [[start, to.start], [stop, to.stop]] as const) {
      for (const m of (masked[i] ?? '').matchAll(r)) found.push({ at: m.index!, len: m[0].length, by: markerComment(name, rules(m[2])) });
    }
    let out = line;
    for (const f of found.sort((a, b) => b.at - a.at)) out = out.slice(0, f.at) + f.by + out.slice(f.at + f.len);
    return out;
  }).join('\n');
}

// START/STOP_no_lint markers of the text, translated for markdownlint, and the rule set helpers they need.
import type { Configuration } from 'markdownlint';
import { maskedLines } from './links.js';

export interface LintMarkers { start: string; stop: string }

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
 * "<!-- markdownlint-disable MD033 -->"), and the numbers (1-based) of the lines that hold a marker. STOP turns back
 * on only the rules that are on in `config`: a plain "markdownlint-enable" would turn on rules that are off by
 * default (MD013, ...). Markers written inside code (`spans`, fenced blocks) are text, not markers.
 */
export function translateMarkers(text: string, markers?: LintMarkers, config?: Configuration): { text: string; markerLines: Set<number> } {
  const markerLines = new Set<number>();
  if (!markers?.start || !markers.stop) return { text, markerLines };
  const re = (name: string) => new RegExp(`<!--\\s*${escapeRe(name)}((?:[\\s,]+[A-Za-z0-9-]+)*)\\s*-->`, 'g');
  const start = re(markers.start);
  const stop = re(markers.stop);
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

// Configuration schema of a BindMD project: types, defaults and normalization (unknown keys and invalid values
// become warnings instead of errors, so a typo never blocks the export).
import type { Warning } from '../types.js';

export type Slot = 'left' | 'center' | 'right';
export type PageNumberPos = Slot | 'off';
export type Orientation = 'portrait' | 'landscape';

export interface Margins { top: string; bottom: string; left: string; right: string }

export interface Config {
  title: string;
  subtitle: string;
  author: string;
  authorFromGit: boolean;
  authorFromGitAll: boolean;
  version: string;
  versionFromGit: boolean;
  /** Date of the document (free text); empty = automatic (dateAuto): today, or the day of the latest Git tag */
  date: string;
  dateAuto: boolean;
  dateFromTag: boolean;
  showDate: boolean;
  lang: string;
  output: string;
  outputDir: string;
  outputUnderscore: boolean;
  cover: boolean;
  toc: boolean;
  tocTitle: string;
  tocDepth: number;
  files: string[];
  exclude: string[];
  excludeZone: { start: string; stop: string };
  page: { size: string; orientation: Orientation; margins: Margins };
  header: { left: string; right: string; logo: string };
  footer: {
    pageNumber: PageNumberPos;
    pageFormat: string;
    left: string;
    center: string;
    right: string;
    image: string;
    imagePosition: Slot;
  };
  code: { colors: boolean };
  lint: { rules: Record<string, unknown>; markers: string; start: string; stop: string };
}

export const DEFAULTS: Config = {
  title: '',
  subtitle: '',
  author: '',
  // empty author: who made the latest Git tag; with authorFromGitAll every author of the commits up to it, A-Z
  authorFromGit: true,
  authorFromGitAll: false,
  version: '',
  versionFromGit: true,
  // empty date: the day the PDF is made, or with dateFromTag the day of the latest Git tag (today without tags)
  date: '',
  dateAuto: true,
  dateFromTag: false,
  showDate: true,
  // empty = the language of the app (command line: of the app settings, else of the system)
  lang: '',
  output: '',
  outputDir: '',
  outputUnderscore: false,
  cover: true,
  toc: true,
  tocTitle: '',
  tocDepth: 3,
  files: [],
  exclude: [],
  excludeZone: { start: 'START_no_print_zone', stop: 'STOP_no_print_zone' },
  page: { size: 'A4', orientation: 'portrait', margins: { top: '18mm', bottom: '18mm', left: '16mm', right: '16mm' } },
  header: { left: '{title}', right: '{section}', logo: '' },
  footer: { pageNumber: 'center', pageFormat: '{page} / {pages}', left: '', center: '', right: '', image: '', imagePosition: 'left' },
  code: { colors: true },
  // markers: those written by "Turn off" (markdownlint, bindmd, custom = start/stop); empty = the app setting
  lint: { rules: {}, markers: '', start: 'START_no_lint', stop: 'STOP_no_lint' },
};

/** Keys of older versions: read without a warning and removed by the next save (links.check is now an app setting) */
export const OBSOLETE_KEYS = ['links'];

/** Paper sizes in millimetres (portrait). */
export const PAGE_SIZES: Record<string, [number, number]> = {
  A3: [297, 420],
  A4: [210, 297],
  A5: [148, 210],
  LETTER: [215.9, 279.4],
  LEGAL: [215.9, 355.6],
};

const SLOTS = ['left', 'center', 'right'];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Merges user values over the defaults, checking types against the defaults themselves.
 * `where` names the configuration source in warnings.
 */
export function normalizeConfig(user: unknown, where: string): { config: Config; warnings: Warning[] } {
  const warnings: Warning[] = [];
  const warn = (message: string, code: string, ...args: string[]) => warnings.push({ source: 'config', severity: 'warning', file: where, message, code, args });

  const merge = (def: unknown, val: unknown, path: string): unknown => {
    if (val === undefined || val === null) return structuredClone(def);
    if (isObj(def)) {
      if (!isObj(val)) { warn(`"${path}" must be a map; default used`, 'mustBeMap', path); return structuredClone(def); }
      // free maps (lint.rules) are taken as they are
      if (Object.keys(def).length === 0) return { ...val };
      const out: Obj = {};
      for (const k of Object.keys(def)) out[k] = merge(def[k], val[k], path ? `${path}.${k}` : k);
      for (const k of Object.keys(val)) if (!(k in def) && !(path === '' && OBSOLETE_KEYS.includes(k))) warn(`unknown key "${path ? path + '.' : ''}${k}" ignored`, 'unknownKey', `${path ? path + '.' : ''}${k}`);
      return out;
    }
    if (Array.isArray(def)) {
      const arr = Array.isArray(val) ? val : [val];
      return arr.map((x) => String(x));
    }
    if (typeof def === 'boolean') {
      if (typeof val === 'boolean') return val;
      warn(`"${path}" must be true or false; default used`, 'mustBeBoolean', path);
      return def;
    }
    if (typeof def === 'number') {
      const n = Number(val);
      if (Number.isFinite(n)) return n;
      warn(`"${path}" must be a number; default used`, 'mustBeNumber', path);
      return def;
    }
    return typeof val === 'string' ? val : String(val);
  };

  if (user !== undefined && user !== null && !isObj(user)) warn('the configuration must be a YAML map; ignored', 'notAMap');
  const config = merge(DEFAULTS, isObj(user) ? user : {}, '') as Config;

  // Value checks
  const c = config;
  c.tocDepth = Math.min(6, Math.max(1, Math.round(c.tocDepth)));
  if (!PAGE_SIZES[c.page.size.toUpperCase()]) { warn(`unknown page size "${c.page.size}"; A4 used`, 'unknownPageSize', c.page.size); c.page.size = 'A4'; }
  if (c.page.orientation !== 'portrait' && c.page.orientation !== 'landscape') {
    warn(`"page.orientation" must be portrait or landscape; portrait used`, 'badOrientation');
    c.page.orientation = 'portrait';
  }
  if (![...SLOTS, 'off'].includes(c.footer.pageNumber)) {
    warn(`"footer.pageNumber" must be left, center, right or off; center used`, 'badPageNumber');
    c.footer.pageNumber = 'center';
  }
  if (!SLOTS.includes(c.footer.imagePosition)) {
    warn(`"footer.imagePosition" must be left, center or right; left used`, 'badImagePosition');
    c.footer.imagePosition = 'left';
  }
  if (c.lint.markers && !['markdownlint', 'bindmd', 'custom'].includes(c.lint.markers)) {
    warn('"lint.markers" must be markdownlint, bindmd or custom; the app setting is used', 'badLintMarkers');
    c.lint.markers = '';
  }
  const { start, stop } = c.excludeZone;
  if (start && stop && (start === stop || start.includes(stop) || stop.includes(start))) {
    warn('"excludeZone.start" and "excludeZone.stop" must differ and neither may contain the other; zones disabled', 'badExcludeZone');
    c.excludeZone = { start: '', stop: '' };
  }
  return { config, warnings };
}

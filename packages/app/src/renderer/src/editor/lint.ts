// Warnings in the editor (phase 5): wavy underlines and gutter marks for the warnings of the open file (markdownlint,
// links), checked by the main process from the current text. Each markdownlint warning offers "Fix" (when markdownlint
// knows how) and "Turn off" (START/STOP_no_lint markers around the block that holds the line).
import { linter, lintGutter, type Action, type Diagnostic } from '@codemirror/lint';
import { ViewPlugin } from '@codemirror/view';
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { StateEffect, type EditorState, type Extension } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import type { WarningInfo } from '../../../shared/types';

/** Asks for a new check of the open file (settings or configuration changed): forceLinting only hurries a check
 *  that is already waiting for the end of the typing. */
const relintEffect = StateEffect.define<null>();
export function relint(view: EditorView): void {
  view.dispatch({ effects: relintEffect.of(null) });
}

export interface LintMarkers { start: string; stop: string; known?: { start: string; stop: string }[] }

/** A marker comment: markdownlint's with spaces ("<!-- markdownlint-disable MD033 -->"), BindMD's without */
export function markerComment(name: string, rules: string[]): string {
  const body = [name, ...rules].join(' ');
  return name.startsWith('markdownlint-') ? `<!-- ${body} -->` : `<!--${body}-->`;
}
const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A whole line holding one of the markers `names`: group 1 = the marker, group 2 = its rules */
export function markerLineRe(names: string[]): RegExp {
  return new RegExp(`^\\s*<!--\\s*(${names.map(escRe).join('|')})((?:[\\s,]+[A-Za-z0-9-]+)*)\\s*-->\\s*$`, 'i');
}
const starts = (m: LintMarkers) => [m.start, ...(m.known ?? []).map((k) => k.start)];
const stops = (m: LintMarkers) => [m.stop, ...(m.known ?? []).map((k) => k.stop)];
export const startLineRe = (m: LintMarkers) => markerLineRe(starts(m));
export const stopLineRe = (m: LintMarkers) => markerLineRe(stops(m));

/** Applies a markdownlint fix: false if the line changed since the check (the warning is out of date). */
export function applyLineFix(view: EditorView, fix: NonNullable<WarningInfo['fix']>): boolean {
  const doc = view.state.doc;
  if (fix.line < 1 || fix.line > doc.lines) return false;
  const line = doc.line(fix.line);
  if (line.text !== fix.expect) return false;
  if (fix.text === null) {
    // the line goes, with its line break
    const from = fix.line < doc.lines ? line.from : Math.max(0, line.from - 1);
    const to = fix.line < doc.lines ? line.to + 1 : line.to;
    view.dispatch({ changes: { from, to }, userEvent: 'input.fix' });
  } else {
    view.dispatch({ changes: { from: line.from, to: line.to, insert: fix.text }, userEvent: 'input.fix' });
  }
  return true;
}

/**
 * Number of the line with the </details> that closes a section open in lines `from`..`to` (nested sections counted),
 * when that is past `to`; null if the lines open no section or it closes within them.
 */
export function detailsEnd(state: EditorState, from: number, to: number): number | null {
  const doc = state.doc;
  let depth = 0;
  let opened = false;
  for (let n = from; n <= doc.lines; n++) {
    const text = doc.line(n).text;
    for (const m of text.matchAll(/<(\/?)details\b[^>]*>/gi)) {
      if (m[1]) depth--;
      else { depth++; opened = true; }
    }
    if (n >= to && (!opened || depth <= 0)) return opened && n > to ? n : null;
  }
  return null;
}

/**
 * Turns a markdownlint rule off around one line: "<!--START_no_lint MD038-->" before the block that holds it (paragraph,
 * list, table, heading, ...) and "<!--STOP_no_lint MD038-->" after it, each on its own line with a blank line, so the
 * Markdown around them does not change.
 */
export function disableRuleAt(view: EditorView, lineNo: number, rule: string, markers: LintMarkers): boolean {
  const { state } = view;
  const doc = state.doc;
  if (lineNo < 1 || lineNo > doc.lines) return false;
  const line = doc.line(lineNo);
  const tree = ensureSyntaxTree(state, doc.length, 200) ?? syntaxTree(state);
  /** Top-level block of the document that holds line n: its first and last line and its kind (null: none, a blank line) */
  const blockOf = (n: number) => {
    const l = doc.line(n);
    let node = tree.resolveInner(l.from + Math.min(l.length, /^\s*/.exec(l.text)![0].length), 1);
    while (node.parent && node.parent.name !== 'Document') node = node.parent;
    if (node.parent?.name !== 'Document') return null;
    return { first: doc.lineAt(node.from), last: doc.lineAt(Math.max(node.from, node.to - 1)), name: node.name };
  };
  const block = blockOf(lineNo);
  let first = block ? block.first : line;
  let last = block ? block.last : line;
  // quotes separated only by blank lines are one group for the reader (MD028 reports the blank line between them):
  // the markers go above the first quote and below the last one, never between them
  if (!block || block.name === 'Blockquote') {
    const quoteFrom = (n: number, step: 1 | -1) => {
      while (n >= 1 && n <= doc.lines && !doc.line(n).text.trim()) n += step;
      const b = n >= 1 && n <= doc.lines ? blockOf(n) : null;
      return b?.name === 'Blockquote' ? b : null;
    };
    for (let b = quoteFrom(first.number - 1, -1); b; b = quoteFrom(b.first.number - 1, -1)) first = b.first;
    for (let b = quoteFrom(last.number + 1, 1); b; b = quoteFrom(b.last.number + 1, 1)) last = b.last;
    // a blank line with no quote on both sides stays on its own
    if (!block && (!doc.line(first.number).text.trim() || !doc.line(last.number).text.trim())) { first = line; last = line; }
  }
  // a <details> section is one block for the reader, but for the parser its HTML ends at the first blank line:
  // the markers go around the whole section, after its </details>
  const section = detailsEnd(state, first.number, last.number);
  if (section) last = doc.line(section);
  // markers already around the block (an earlier "Turn off"): the rule joins them, never a second pair
  const near = (from: number, step: 1 | -1) => {
    for (let n = from; n >= 1 && n <= doc.lines; n += step) {
      const l = doc.line(n);
      if (l.text.trim()) return l;
    }
    return null;
  };
  const above = near(first.number - 1, -1);
  const below = near(last.number + 1, 1);
  // any known pair (BindMD's, the project's, markdownlint's): the rule joins it, in its own form
  const startM = above && startLineRe(markers).exec(above.text);
  const stopM = below && stopLineRe(markers).exec(below.text);
  if (above && below && startM && stopM) {
    const listed = startM[2].split(/[\s,]+/).filter(Boolean);
    if (!listed.length || listed.some((r) => r.toUpperCase() === rule.toUpperCase())) return false;   // already off here
    const stopListed = stopM[2].split(/[\s,]+/).filter(Boolean);
    view.dispatch({
      changes: [
        { from: above.from, to: above.to, insert: markerComment(startM[1], [...listed, rule]) },
        { from: below.from, to: below.to, insert: markerComment(stopM[1], [...stopListed, rule]) },
      ],
      userEvent: 'input.fix.off',
    });
    return true;
  }
  const before = first.number > 1 && doc.line(first.number - 1).text.trim() ? '\n' : '';
  const after = last.number < doc.lines && doc.line(last.number + 1).text.trim() ? '\n' : '';
  view.dispatch({
    changes: [
      { from: first.from, insert: `${before}${markerComment(markers.start, [rule])}\n\n` },
      { from: last.to, insert: `\n\n${markerComment(markers.stop, [rule])}${after}` },
    ],
    userEvent: 'input.fix.off',
  });
  return true;
}

export interface LintHooks {
  /** Warnings of the current text of the open file; null when there is no file */
  check: (view: EditorView) => Promise<WarningInfo[] | null>;
  /** Translated text of a warning */
  text: (w: WarningInfo) => string;
  /** Names of the buttons and their tooltips */
  labels: () => { fix: string; disable: string; fixTip: string; disableTip: string };
  markers: () => LintMarkers;
}

/** Position of a warning in the text: its columns when known, otherwise the whole line. */
function rangeOf(view: EditorView, w: WarningInfo): { from: number; to: number } {
  const doc = view.state.doc;
  const n = Math.min(Math.max(w.line ?? 1, 1), doc.lines);
  const line = doc.line(n);
  const from = w.column ? Math.min(line.from + w.column - 1, line.to) : line.from;
  const to = w.length ? Math.min(from + w.length, line.to) : line.to;
  return { from, to: Math.max(from, to) };
}

export function lintExtension(h: LintHooks): Extension[] {
  return [
    linter(async (view) => {
      const ws = await h.check(view);
      if (!ws) return [];
      const labels = h.labels();
      return ws.map((w): Diagnostic => {
        const actions: Action[] = [];
        if (w.fix) {
          const fix = w.fix;
          // the warning follows the edits made since the check: its line is where it is now
          const moved = (v: EditorView, from: number) => v.state.doc.lineAt(from).number - (w.line ?? fix.line);
          actions.push({ name: labels.fix, apply: (v, from) => { applyLineFix(v, { ...fix, line: fix.line + moved(v, from) }); } });
        }
        if (w.source === 'lint' && w.rule && w.line) {
          const { rule } = w;
          actions.push({ name: labels.disable, apply: (v, from) => { disableRuleAt(v, v.state.doc.lineAt(from).number, rule, h.markers()); } });
        }
        return {
          ...rangeOf(view, w),
          severity: w.severity === 'error' ? 'error' : w.severity === 'info' ? 'info' : 'warning',
          message: h.text(w),
          source: w.rule,
          actions,
        };
      });
    }, { delay: 600, needsRefresh: (u) => u.transactions.some((tr) => tr.effects.some((e) => e.is(relintEffect))) }),
    lintGutter(),
    // the buttons of the warning tooltips say what they do, as those of the warnings panel
    ViewPlugin.define((view) => {
      const over = (e: MouseEvent) => {
        const b = (e.target as HTMLElement).closest?.('.cm-diagnosticAction') as HTMLElement | null;
        if (!b) return;
        const l = h.labels();
        b.title = b.textContent === l.fix ? l.fixTip : b.textContent === l.disable ? l.disableTip : '';
      };
      view.dom.addEventListener('mouseover', over);
      return { destroy: () => view.dom.removeEventListener('mouseover', over) };
    }),
  ];
}

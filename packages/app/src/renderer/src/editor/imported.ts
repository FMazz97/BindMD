// Lines brought in from the disk (changed by another program, loaded or merged): highlighted until the user writes in
// the file, so that coming back from the other editor one sees what arrived.
import { RangeSetBuilder, StateEffect, StateField, type EditorState, type Transaction } from '@codemirror/state';
import { Decoration, EditorView, hoverTooltip, type DecorationSet } from '@codemirror/view';
import { commonLines } from './formatting';

/** Highlights these lines (numbers from 1) of the current text, with the note shown when the mouse is over them */
export const markImported = StateEffect.define<{ lines: number[]; note: string }>();

export const importedLines = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr: Transaction) {
    for (const e of tr.effects) {
      if (!e.is(markImported)) continue;
      const b = new RangeSetBuilder<Decoration>();
      const line = Decoration.line({ class: 'cm-imported', note: e.value.note });
      for (const n of e.value.lines) if (n >= 1 && n <= tr.state.doc.lines) { const from = tr.state.doc.line(n).from; b.add(from, from, line); }
      return b.finish();
    }
    if (!tr.docChanged) return deco;
    // the user writes in the file: the highlight has done its job
    if (tr.isUserEvent('input') || tr.isUserEvent('delete') || tr.isUserEvent('move') || tr.isUserEvent('undo') || tr.isUserEvent('redo')) return Decoration.none;
    return deco.map(tr.changes);
  },
  provide: (f) => EditorView.decorations.from(f),
});

/** The mouse over a highlighted line shows why it is yellow (the message may be gone already) */
export const importedTooltip = hoverTooltip((view, pos) => {
  const at = view.state.doc.lineAt(pos).from;
  let note = '';
  view.state.field(importedLines, false)?.between(at, at, (from, _to, deco) => { if (from === at) note = (deco.spec as { note?: string }).note ?? ''; });
  if (!note) return null;
  return {
    pos: at, end: view.state.doc.lineAt(pos).to, above: true,
    create: () => { const dom = document.createElement('div'); dom.className = 'cm-imported-tip'; dom.textContent = note; return { dom }; },
  };
});

/** Lines (numbers from 1) of `next` that are new or changed compared with `before` */
export function changedLines(before: string, next: string): number[] {
  const a = before.split('\n'), b = next.split('\n');
  const pairs = commonLines(a, b);
  if (!pairs) return b.map((_, i) => i + 1);
  const kept = new Set(pairs.map(([, j]) => j));
  const out: number[] = [];
  b.forEach((text, j) => { if (!kept.has(j) && text.trim()) out.push(j + 1); });
  return out;
}

/** The same state with these lines highlighted */
export const withImported = (state: EditorState, lines: number[], note: string): EditorState =>
  state.update({ effects: markImported.of({ lines, note }) }).state;

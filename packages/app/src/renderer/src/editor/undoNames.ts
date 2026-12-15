// Names of the steps of Undo / Redo, for the menus of the two buttons ("Typing "word"", "Bold", "Paste", …).
// CodeMirror's history keeps the changes but not what they were: this field follows it, one name per step, from the
// kind of edit (userEvent) or from the name a toolbar command gives just before it runs (`nameNext`).
import { redoDepth, undoDepth } from '@codemirror/commands';
import { StateEffect, StateField, type EditorState, type Transaction } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import type { TextKey } from '../../../shared/i18n';

/** Name of a step: a text key, with the text typed or pasted for typing and pasting */
export interface StepName { key: TextKey; text?: string }

/** Names the next edit (dispatched by a command just before it changes the text) */
export const nameEffect = StateEffect.define<TextKey>();

interface Names { undo: StepName[]; redo: StepName[]; pending: TextKey | null }

/** Longest piece of typed or pasted text kept in a name */
const TEXT_MAX = 24;

/** Name of an edit from its kind */
function nameOf(tr: Transaction, pending: TextKey | null): StepName {
  if (pending) return { key: pending };
  let inserted = '';
  tr.changes.iterChanges((_fa, _ta, _fb, _tb, ins) => { inserted += ins.toString(); });
  const text = inserted.replace(/\s+/g, ' ');
  if (tr.isUserEvent('input.type')) return /^\n/.test(inserted) ? { key: 'actNewline' } : { key: 'actTyping', text };
  if (tr.isUserEvent('input.paste')) return { key: 'actPaste', text };
  if (tr.isUserEvent('input.drop') || tr.isUserEvent('move.drop')) return { key: 'actDrop' };
  if (tr.isUserEvent('input.indent')) return { key: 'actIndent' };
  if (tr.isUserEvent('input.replace')) return { key: 'actReplace' };
  if (tr.isUserEvent('input.complete')) return { key: 'actComplete' };
  if (tr.isUserEvent('input.fix.off')) return { key: 'actRuleOff' };
  if (tr.isUserEvent('input.fix')) return { key: 'actFix' };
  if (tr.isUserEvent('input.format')) return { key: 'actFormatting' };
  if (tr.isUserEvent('delete.cut')) return { key: 'actCut' };
  if (tr.isUserEvent('delete')) return { key: 'actDelete' };
  if (tr.isUserEvent('move.line')) return { key: 'actMoveLines' };
  // Enter (CodeMirror marks it only as "input"), and typing that writes a pair, as ( or ' with its closing one
  if (tr.isUserEvent('input')) return /^\n/.test(inserted) ? { key: 'actNewline' } : { key: 'actTyping', text };
  return { key: 'actEdit' };
}

const clip = (s: string) => (s.length > TEXT_MAX ? s.slice(0, TEXT_MAX - 1) + '…' : s);

export const undoNames = StateField.define<Names>({
  create: () => ({ undo: [], redo: [], pending: null }),
  update(v, tr) {
    let pending: TextKey | null = null;
    for (const e of tr.effects) if (e.is(nameEffect)) pending = e.value;
    if (pending) return { ...v, pending };
    const u0 = undoDepth(tr.startState), u1 = undoDepth(tr.state), r1 = redoDepth(tr.state);
    let undo = v.undo, redo = v.redo;
    if (tr.isUserEvent('undo')) {
      for (let k = u0; k > u1; k--) { const n = undo[undo.length - 1]; undo = undo.slice(0, -1); if (n) redo = [...redo, n]; }
    } else if (tr.isUserEvent('redo')) {
      for (let k = u0; k < u1; k++) { const n = redo[redo.length - 1]; redo = redo.slice(0, -1); if (n) undo = [...undo, n]; }
    } else if (tr.docChanged) {
      const name = nameOf(tr, v.pending);
      if (u1 > u0) undo = [...undo, { ...name, text: name.text === undefined ? undefined : clip(name.text) }];
      else if (u1 === u0 && undo.length && !v.pending) {
        // joined to the last step (typing and deleting go on in the same step): the typed text grows
        const last = undo[undo.length - 1];
        // (Enter and then typing at once are one step too: it is typing)
        if (last.key === 'actNewline' && name.key === 'actTyping' && name.text) undo = [...undo.slice(0, -1), { key: 'actTyping', text: clip(name.text) }];
        else if (last.key === 'actTyping' && name.key === 'actTyping' && name.text && !last.text?.endsWith('…')) {
          undo = [...undo.slice(0, -1), { ...last, text: clip(((last.text ?? '') + name.text).replace(/ {2,}/g, ' ')) }];
        }
      }
    }
    // in step with the history (it drops its oldest steps; a new edit clears Redo)
    if (undo.length > u1) undo = undo.slice(undo.length - u1);
    while (undo.length < u1) undo = [{ key: 'actEdit' }, ...undo];
    if (redo.length > r1) redo = redo.slice(redo.length - r1);
    while (redo.length < r1) redo = [{ key: 'actEdit' }, ...redo];
    if (undo === v.undo && redo === v.redo && !v.pending) return v;
    return { undo, redo, pending: null };
  },
});

/** Names the next edit of `view` (call it right before the command that makes it) */
export function nameNext(view: EditorView, key: TextKey): void {
  view.dispatch({ effects: nameEffect.of(key) });
}

/** Runs `run` with the name `key` for the edit it makes */
export function named(key: TextKey, run: (v: EditorView) => boolean): (v: EditorView) => boolean {
  return (v) => { nameNext(v, key); return run(v); };
}

/** Names of the steps of Undo and Redo, the next one first */
export function stepNames(state: EditorState | null): { undo: StepName[]; redo: StepName[] } {
  const v = state?.field(undoNames, false);
  // spaces at the ends of the typed text are left out (kept while typing, to join the words)
  const show = (n: StepName): StepName => (n.text === undefined ? n : { ...n, text: n.text.trim() || undefined });
  return v ? { undo: v.undo.map(show).reverse(), redo: v.redo.map(show).reverse() } : { undo: [], redo: [] };
}

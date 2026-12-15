import { history, isolateHistory, redo, undo } from '@codemirror/commands';
import { EditorState, type Transaction, type TransactionSpec } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { stepNames, undoNames } from '../src/renderer/src/editor/undoNames';

/** A stand-in for the editor: state and dispatch, enough for the history commands and nameNext */
function editor(doc = '') {
  const v = {
    state: EditorState.create({ doc, extensions: [history(), undoNames] }),
    dispatch(tr: Transaction | TransactionSpec) {
      v.state = ('startState' in tr ? tr : v.state.update(tr)).state;
    },
  };
  return v;
}
type Ed = ReturnType<typeof editor>;
const type = (v: Ed, text: string, isolate = false) => v.dispatch({
  changes: { from: v.state.doc.length, insert: text }, userEvent: 'input.type',
  annotations: isolate ? isolateHistory.of('before') : [],
});
const names = (v: Ed) => {
  const s = stepNames(v.state);
  const f = (n: { key: string; text?: string }) => (n.text ? `${n.key} ${n.text}` : n.key);
  return { undo: s.undo.map(f), redo: s.redo.map(f) };
};

describe('names of the undo steps', () => {
  it('typing makes one step with its text; a new step after a pause', () => {
    const v = editor();
    type(v, 'ciao');
    type(v, ' mondo');
    expect(names(v).undo).toEqual(['actTyping ciao mondo']);
    type(v, '!', true);
    expect(names(v).undo).toEqual(['actTyping !', 'actTyping ciao mondo']);
  });
  it('a command names its edit; undo and redo move the names', () => {
    const v = editor('a');
    v.dispatch({ changes: { from: 0, insert: '**' }, userEvent: 'input.format' });
    v.dispatch({ changes: { from: v.state.doc.length, insert: 'xyz' }, userEvent: 'input.paste' });
    v.dispatch({ changes: { from: 0, to: 1 }, userEvent: 'delete.cut' });
    expect(names(v).undo).toEqual(['actCut', 'actPaste xyz', 'actFormatting']);
    undo(v);
    undo(v);
    expect(names(v)).toEqual({ undo: ['actFormatting'], redo: ['actPaste xyz', 'actCut'] });
    redo(v);
    expect(names(v)).toEqual({ undo: ['actPaste xyz', 'actFormatting'], redo: ['actCut'] });
    // a new edit clears Redo
    type(v, 'k', true);
    expect(names(v).redo).toEqual([]);
  });
});

describe('named commands', () => {
  it('the name given before the command is the name of its step, only for that step', async () => {
    const { nameNext } = await import('../src/renderer/src/editor/undoNames');
    const v = editor('a');
    nameNext(v as never, 'actBold');
    v.dispatch({ changes: { from: 0, insert: '**' }, userEvent: 'input.format' });
    v.dispatch({ changes: { from: 0, insert: '>' }, userEvent: 'input.format' });
    expect(names(v).undo).toEqual(['actFormatting', 'actBold']);
  });
});

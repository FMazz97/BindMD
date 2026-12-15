import { indentLess, indentMore } from '@codemirror/commands';
import { insertNewlineContinueMarkup, markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { indentUnit } from '@codemirror/language';
import { EditorSelection, EditorState, type Transaction } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { continueOrderedTask, taskParents } from '../src/renderer/src/editor/formatting';

/** Editor state with the cursor at | */
function at(text: string) {
  const pos = text.indexOf('|');
  return EditorState.create({
    doc: text.replace('|', ''), selection: EditorSelection.cursor(pos),
    extensions: [markdown({ base: markdownLanguage }), taskParents, EditorState.tabSize.of(4), indentUnit.of('    ')],
  });
}
/** Runs a command and gives the new text */
function run(state: EditorState, cmd: (t: { state: EditorState; dispatch: (tr: Transaction) => void }) => boolean) {
  let out = state;
  cmd({ state, dispatch: (tr) => { out = tr.state; } });
  return out;
}
const typeText = (state: EditorState, text: string) =>
  state.update({ changes: { from: state.selection.main.head, insert: text }, selection: { anchor: state.selection.main.head + text.length }, userEvent: 'input.type' }).state;

describe('parent tasks follow their sub-items while writing', () => {
  it('a new task to do under done ones makes the parent and its parents partly done', () => {
    let s = at('- [x] A\n    - [x] B\n        - [x] C|');
    s = run(s, insertNewlineContinueMarkup);
    expect(s.doc.toString()).toBe('- [-] A\n    - [-] B\n        - [x] C\n        - [ ] ');
  });
  it('the same in numbered task lists', () => {
    let s = at('1. [x] A\n    1. [x] B|');
    s = run(s, continueOrderedTask);
    expect(s.doc.toString()).toBe('1. [-] A\n    1. [x] B\n    2. [ ] ');
    expect(s.selection.main.head).toBe(s.doc.length);
    // Enter on the empty item leaves the list
    s = run(s, continueOrderedTask);
    expect(s.doc.toString()).toBe('1. [x] A\n    1. [x] B\n    ');
  });
  it('indenting a task under a done one, and back', () => {
    let s = at('- [x] A\n    - [x] B\n- [ ] C|');
    s = run(s, indentMore);
    expect(s.doc.toString()).toBe('- [-] A\n    - [x] B\n    - [ ] C');
    s = run(s, indentLess);
    expect(s.doc.toString()).toBe('- [x] A\n    - [x] B\n- [ ] C');
  });
  it('ticking a sub-item by hand updates the parent', () => {
    let s = at('- [-] A\n    - [x] B\n    - [| ] C');
    s = s.update({ changes: { from: s.selection.main.head, to: s.selection.main.head + 1, insert: 'x' }, userEvent: 'input.type' }).state;
    expect(s.doc.toString()).toBe('- [x] A\n    - [x] B\n    - [x] C');
  });
  it('deleting the task to do makes the parent done again', () => {
    let s = at('- [-] A\n    - [x] B\n    - [ ] C');
    const l = s.doc.line(3);
    s = s.update({ changes: { from: l.from - 1, to: l.to }, userEvent: 'delete' }).state;
    expect(s.doc.toString()).toBe('- [x] A\n    - [x] B');
  });
  it('keeps what the edit writes on the parent itself, and leaves other text alone', () => {
    let s = at('- [| ] A\n    - [x] B\n    - [ ] C');
    s = s.update({ changes: { from: 3, to: 4, insert: 'x' }, userEvent: 'input.type' }).state;
    expect(s.doc.toString()).toBe('- [x] A\n    - [x] B\n    - [ ] C');
    s = typeText(at('- [x] A\n    - [x] B\n\nText|'), ' more');
    expect(s.doc.toString()).toBe('- [x] A\n    - [x] B\n\nText more');
  });
  it('undo takes back the parent too', () => {
    // the parent change is in the same transaction as the edit
    const s = at('- [x] A\n    - [x] B|');
    let tr: Transaction | null = null;
    insertNewlineContinueMarkup({ state: s, dispatch: (t) => { tr = t; } });
    expect(tr!.state.doc.toString()).toBe('- [-] A\n    - [x] B\n    - [ ] ');
    expect(tr!.startState.doc.toString()).toBe('- [x] A\n    - [x] B');
  });
});

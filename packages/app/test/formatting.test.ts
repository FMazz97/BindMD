import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { EditorSelection, EditorState, type TransactionSpec, type Transaction } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { describe, expect, it } from 'vitest';
import {
  insertAlert, insertCodeBlock, replaceText, toggleInline, toggleList, toggleQuote, toggleTask,
} from '../src/renderer/src/editor/formatting';

/** Minimal stand-in for an EditorView: state, dispatch and focus are all the commands use. */
function fakeView(doc: string, anchor = 0, head = anchor) {
  const v = {
    state: EditorState.create({ doc, selection: EditorSelection.single(anchor, head), extensions: markdown({ base: markdownLanguage }) }),
    dispatch(spec: TransactionSpec | Transaction) {
      v.state = ('changes' in spec && 'startState' in spec) ? (spec as Transaction).state : v.state.update(spec as TransactionSpec).state;
    },
    focus() {},
  };
  return v as unknown as EditorView & { state: EditorState };
}
const sel = (v: EditorView) => v.state.sliceDoc(v.state.selection.main.from, v.state.selection.main.to);

describe('inline marks', () => {
  it('wraps the selection and keeps it selected, then removes the marks again', () => {
    const v = fakeView('a word here', 2, 6);
    toggleInline(v, '**');
    expect(v.state.doc.toString()).toBe('a **word** here');
    expect(sel(v)).toBe('word');
    toggleInline(v, '**');
    expect(v.state.doc.toString()).toBe('a word here');
  });
  it('puts the cursor between the marks when nothing is selected', () => {
    const v = fakeView('x', 1);
    toggleInline(v, '_');
    expect(v.state.doc.toString()).toBe('x__');
    expect(v.state.selection.main.head).toBe(2);
  });
});

describe('lines', () => {
  it('makes bullet, numbered and task lists, keeping the indentation, and toggles them off', () => {
    const v = fakeView('one\n  two\nthree', 0, 15);
    toggleList(v, 'ordered');
    expect(v.state.doc.toString()).toBe('1. one\n  2. two\n3. three');
    toggleList(v, 'task');
    expect(v.state.doc.toString()).toBe('- [ ] one\n  - [ ] two\n- [ ] three');
    toggleList(v, 'task');
    expect(v.state.doc.toString()).toBe('one\n  two\nthree');
    toggleList(v, 'bullet');
    expect(v.state.doc.toString()).toBe('- one\n  - two\n- three');
  });
  it('converts a list into another kind at every level, moving sub-items with the text of their item', () => {
    const v = fakeView('- [x] one\n  - [-] sub\n    more text\n- [ ] two\n\nafter', 3);
    toggleList(v, 'orderedTask');
    expect(v.state.doc.toString()).toBe('1. [x] one\n   1. [-] sub\n      more text\n2. [ ] two\n\nafter');
    toggleList(v, 'ordered');
    expect(v.state.doc.toString()).toBe('1. one\n   1. sub\n      more text\n2. two\n\nafter');
    toggleList(v, 'bullet');
    expect(v.state.doc.toString()).toBe('- one\n  - sub\n    more text\n- two\n\nafter');
    toggleList(v, 'task');
    expect(v.state.doc.toString()).toBe('- [ ] one\n  - [ ] sub\n    more text\n- [ ] two\n\nafter');
    toggleList(v, 'task');
    expect(v.state.doc.toString()).toBe('one\n  sub\n    more text\ntwo\n\nafter');
  });
  it('with only the cursor, takes the whole list, also across the blank lines of a loose list', () => {
    const v = fakeView('text\n\n1. a\n\n2. b\n   - c\n\nend', 15);
    toggleList(v, 'bullet');
    expect(v.state.doc.toString()).toBe('text\n\n- a\n\n- b\n  - c\n\nend');
  });
  it('with only the cursor, stops where a list with another kind of marker starts', () => {
    const v = fakeView('- a\n\n1. b\n   - c\n\n2. d\n\n* e', 6);
    toggleList(v, 'bullet');
    expect(v.state.doc.toString()).toBe('- a\n\n- b\n  - c\n\n- d\n\n* e');
  });
  it('leaves the cursor after the characters added in front of the line', () => {
    const v = fakeView('word', 0);
    toggleList(v, 'task');
    expect(v.state.doc.toString()).toBe('- [ ] word');
    expect(v.state.selection.main.head).toBe(6);
    const e = fakeView('');
    toggleList(e, 'ordered');
    expect(e.state.selection.main.head).toBe(3);
    const s = fakeView('one\ntwo', 0, 7);
    toggleList(s, 'bullet');
    expect(sel(s)).toBe('one\n- two');
  });
  it('changes the language of the code block the cursor is in instead of nesting one', () => {
    const v = fakeView('```text\nx\n```', 9);
    insertCodeBlock(v, 'python');
    expect(v.state.doc.toString()).toBe('```python\nx\n```');
    const w = fakeView('```\nx\n```', 4);
    insertCodeBlock(w, 'bash');
    expect(w.state.doc.toString()).toBe('```bash\nx\n```');
  });
  it('keeps the text selected inside a new code block', () => {
    const v = fakeView('a\nb', 0, 3);
    insertCodeBlock(v, 'text');
    expect(v.state.doc.toString()).toBe('```text\na\nb\n```');
    expect(sel(v)).toBe('a\nb');
  });
  it('quotes and unquotes', () => {
    const v = fakeView('a\n\nb', 0, 4);
    toggleQuote(v);
    expect(v.state.doc.toString()).toBe('> a\n>\n> b');
    toggleQuote(v);
    expect(v.state.doc.toString()).toBe('a\n\nb');
  });
  it('makes an alert, then changes its kind', () => {
    const v = fakeView('careful\nreally', 0, 14);
    insertAlert(v, 'WARNING');
    expect(v.state.doc.toString()).toBe('> [!WARNING]\n> careful\n> really');
    insertAlert(v, 'NOTE');
    expect(v.state.doc.toString()).toBe('> [!NOTE]\n> careful\n> really');
  });
  it('puts lines in a code block, or an empty block with the cursor inside', () => {
    const v = fakeView('x = 1', 0, 5);
    insertCodeBlock(v, 'python');
    expect(v.state.doc.toString()).toBe('```python\nx = 1\n```');
    const e = fakeView('');
    insertCodeBlock(e, '');
    expect(e.state.doc.toString()).toBe('```\n\n```');
    expect(e.state.selection.main.head).toBe(4);
  });
});

describe('task boxes from the preview', () => {
  it('toggles the n-th box, skipping code and the zones excluded from the PDF', () => {
    const doc = '- [ ] a\n```\n- [ ] code\n```\n<!-- START_no_print_zone -->\n- [ ] hidden\n<!-- STOP_no_print_zone -->\n- [ ] b\n';
    const v = fakeView(doc);
    expect(toggleTask(v, 1, true, { start: 'START_no_print_zone', stop: 'STOP_no_print_zone' })).toBe(true);
    expect(v.state.doc.toString()).toBe(doc.replace('- [ ] b', '- [x] b'));
    toggleTask(v, 0, true);
    expect(v.state.doc.toString().startsWith('- [x] a')).toBe(true);
  });
});

describe('task hierarchy', () => {
  const doc = '- [ ] togliere\n  - [ ] Unifilare\n  - [ ] QP&C\n  - [ ] QCOM\n- [ ] altro\n';
  it('marks the parent [-] when some sub-items are done, [x] when all are, [ ] when none', () => {
    const v = fakeView(doc);
    toggleTask(v, 1, true);
    expect(v.state.doc.toString()).toBe(doc.replace('- [ ] togliere', '- [-] togliere').replace('- [ ] Unifilare', '- [x] Unifilare'));
    toggleTask(v, 2, true);
    toggleTask(v, 3, true);
    expect(v.state.doc.toString()).toBe('- [x] togliere\n  - [x] Unifilare\n  - [x] QP&C\n  - [x] QCOM\n- [ ] altro\n');
    toggleTask(v, 2, false);
    expect(v.state.doc.toString().split('\n')[0]).toBe('- [-] togliere');
    toggleTask(v, 1, false);
    toggleTask(v, 3, false);
    expect(v.state.doc.toString()).toBe(doc);
  });
  it('ticking a parent ticks all its sub-items, at every depth; [-] boxes count as boxes', () => {
    const v = fakeView('- [-] a\n  - [x] b\n  - [ ] c\n    - [ ] d\n- [ ] e\n');
    toggleTask(v, 0, true);
    expect(v.state.doc.toString()).toBe('- [x] a\n  - [x] b\n  - [x] c\n    - [x] d\n- [ ] e\n');
    toggleTask(v, 3, false);
    expect(v.state.doc.toString()).toBe('- [-] a\n  - [x] b\n  - [ ] c\n    - [ ] d\n- [ ] e\n');
    toggleTask(v, 4, true);
    expect(v.state.doc.toString().endsWith('- [x] e\n')).toBe(true);
  });
});

describe('replaceText', () => {
  it('changes only the lines that differ, so the cursor stays on its line', () => {
    const v = fakeView('# A\n## B\ntext\nend', 15);   // cursor at the end of "end"
    replaceText(v, '# A\n\n## B\n\ntext\nend\n');
    expect(v.state.doc.toString()).toBe('# A\n\n## B\n\ntext\nend\n');
    expect(v.state.doc.lineAt(v.state.selection.main.head).text).toBe('end');
  });
  it('keeps the cursor on a rewritten line', () => {
    const doc = '# T\n## S\n* uno\n\n*parola*';
    const v = fakeView(doc, doc.length - 3);
    replaceText(v, '# T\n\n## S\n\n- uno\n\n_parola_\n');
    expect(v.state.doc.lineAt(v.state.selection.main.head).text).toBe('_parola_');
    expect(v.state.selection.main.head - v.state.doc.lineAt(v.state.selection.main.head).from).toBe(5);
  });
  it('handles lines removed at the end and at the start', () => {
    const v = fakeView('\n\nx\n\n\n');
    replaceText(v, 'x\n');
    expect(v.state.doc.toString()).toBe('x\n');
    const w = fakeView('a\nb');
    replaceText(w, 'a\nb\nc');
    expect(w.state.doc.toString()).toBe('a\nb\nc');
    const z = fakeView('a\nb\nc');
    replaceText(z, 'a');
    expect(z.state.doc.toString()).toBe('a');
  });
});

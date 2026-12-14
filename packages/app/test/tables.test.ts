import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { EditorSelection, EditorState, type Transaction, type TransactionSpec } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { describe, expect, it } from 'vitest';
import { alignColumn, insertTable, moveCell, pipesOf } from '../src/renderer/src/editor/tables';
import { insertDetails } from '../src/renderer/src/editor/formatting';
import { disableRuleAt } from '../src/renderer/src/editor/lint';

function fakeView(doc: string, anchor = 0) {
  const v = {
    state: EditorState.create({ doc, selection: EditorSelection.single(anchor), extensions: markdown({ base: markdownLanguage }) }),
    dispatch(spec: TransactionSpec | Transaction) {
      v.state = ('changes' in spec && 'startState' in spec) ? (spec as Transaction).state : v.state.update(spec as TransactionSpec).state;
    },
    focus() {},
  };
  return v as unknown as EditorView & { state: EditorState };
}

const M = { start: 'START_no_lint', stop: 'STOP_no_lint' };

describe('tables', () => {
  it('aligns the column of the cursor in the delimiter row', () => {
    const doc = '| A | B |\n| --- | :--- |\n| 1 | 2 |\n';
    const v = fakeView(doc, doc.indexOf('2'));
    alignColumn(v, 'center');
    expect(v.state.doc.toString()).toBe('| A | B |\n| --- | :---: |\n| 1 | 2 |\n');
    alignColumn(v, 'right');
    expect(v.state.doc.toString()).toBe('| A | B |\n| --- | ---: |\n| 1 | 2 |\n');
    v.dispatch({ selection: { anchor: 2 } });
    alignColumn(v, 'left');
    expect(v.state.doc.toString()).toBe('| A | B |\n| :--- | ---: |\n| 1 | 2 |\n');
    const bare = fakeView('A | B\n--|--\n1 | 2\n', 15);
    alignColumn(bare, 'none');
    alignColumn(bare, 'right');
    expect(bare.state.doc.toString()).toBe('A | B\n--|---:\n1 | 2\n');
    expect(alignColumn(fakeView('text', 1), 'left')).toBe(false);
  });
  it('finds the cell separators, skipping escaped pipes and code', () => {
    expect(pipesOf('| a \\| b | `x|y` |')).toEqual([0, 9, 17]);
  });
  it('inserts a table on an empty line with the cursor in the first title', () => {
    const v = fakeView('# T\n\n');
    v.dispatch({ selection: { anchor: 5 } });
    insertTable(v);
    expect(v.state.doc.toString()).toBe('# T\n\n| | |\n| :--- | :--- |\n| | |\n');
    expect(v.state.selection.main.head).toBe(5 + 2);
  });
  it('after a line of text it leaves a blank line', () => {
    const v = fakeView('Testo', 5);
    insertTable(v);
    expect(v.state.doc.toString()).toBe('Testo\n\n| | |\n| :--- | :--- |\n| | |\n');
  });
  const TABLE = '| A | B |\n| :--- | :--- |\n| c | d |\n';
  const sel = (v: EditorView) => v.state.sliceDoc(v.state.selection.main.from, v.state.selection.main.to);
  it('Tab goes to the next cell, to the first cell of the next row skipping the delimiter row', () => {
    const v = fakeView(TABLE, 2);
    moveCell(1)(v);
    expect(sel(v)).toBe('B');
    moveCell(1)(v);
    expect(sel(v)).toBe('c');
    moveCell(-1)(v);
    expect(sel(v)).toBe('B');
  });
  it('Tab in the last cell adds a row; Shift+Tab in the first title stays', () => {
    const v = fakeView(TABLE, TABLE.indexOf('d'));
    moveCell(1)(v);
    expect(v.state.doc.toString()).toBe(TABLE.slice(0, -1) + '\n| | |\n');
    const w = fakeView(TABLE, 2);
    expect(moveCell(-1)(w)).toBe(true);
    expect(w.state.selection.main.head).toBe(2);
  });
  it('Tab outside a table does nothing here', () => {
    expect(moveCell(1)(fakeView('testo\n', 1))).toBe(false);
  });
  it('details wraps the selected lines and selects the title', () => {
    const v = fakeView('Prima\nriga\n\nDopo\n');
    v.dispatch({ selection: { anchor: 6, head: 8 } });
    insertDetails(v, 'Dettagli', 'Contenuto', M);
    expect(v.state.doc.toString()).toBe('Prima\n\n<!--START_no_lint MD033-->\n<details>\n<summary>Dettagli</summary>\n\nriga\n\n</details>\n<!--STOP_no_lint MD033-->\n\nDopo\n');
    expect(sel(v)).toBe('Dettagli');
  });
  it('details on the last empty line keeps the final newline and gets a content line', () => {
    const v = fakeView('Testo\n', 6);
    insertDetails(v, 'Dettagli', 'Contenuto', M);
    expect(v.state.doc.toString()).toBe('Testo\n\n<!--START_no_lint MD033-->\n<details>\n<summary>Dettagli</summary>\n\nContenuto\n\n</details>\n<!--STOP_no_lint MD033-->\n');
  });
  it('"Turn off" on a details section puts the STOP marker after </details>', () => {
    const v = fakeView('Testo\n\n<details>\n<summary>T</summary>\n\nx\n\n</details>\n\nDopo\n');
    disableRuleAt(v, 3, 'MD033', M);
    expect(v.state.doc.toString()).toBe('Testo\n\n<!--START_no_lint MD033-->\n\n<details>\n<summary>T</summary>\n\nx\n\n</details>\n\n<!--STOP_no_lint MD033-->\n\nDopo\n');
  });
});

import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { EditorState, type Transaction, type TransactionSpec } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { describe, expect, it } from 'vitest';
import { applyLineFix, disableRuleAt } from '../src/renderer/src/editor/lint';

function fakeView(doc: string) {
  const v = {
    state: EditorState.create({ doc, extensions: markdown({ base: markdownLanguage }) }),
    dispatch(spec: TransactionSpec | Transaction) {
      v.state = ('changes' in spec && 'startState' in spec) ? (spec as Transaction).state : v.state.update(spec as TransactionSpec).state;
    },
    focus() {},
  };
  return v as unknown as EditorView & { state: EditorState };
}
const markers = { start: 'START_no_lint', stop: 'STOP_no_lint' };

describe('Fix', () => {
  it('replaces the line only if it is still the one that was checked', () => {
    const v = fakeView('# T\n\nUse ` code` here.\n');
    expect(applyLineFix(v, { line: 3, text: 'Use `code` here.', expect: 'Use ` code` changed.' })).toBe(false);
    expect(applyLineFix(v, { line: 3, text: 'Use `code` here.', expect: 'Use ` code` here.' })).toBe(true);
    expect(v.state.doc.toString()).toBe('# T\n\nUse `code` here.\n');
  });
  it('removes a line with its line break', () => {
    const v = fakeView('a\n\n\nb\n');
    applyLineFix(v, { line: 3, text: null, expect: '' });
    expect(v.state.doc.toString()).toBe('a\n\nb\n');
  });
});

describe('Turn off', () => {
  it('puts the markers around the whole block that holds the line', () => {
    const v = fakeView('# T\n\n- one\n- ` two`\n- three\n\nend\n');
    disableRuleAt(v, 4, 'MD038', markers);
    expect(v.state.doc.toString()).toBe(
      '# T\n\n<!--START_no_lint MD038-->\n\n- one\n- ` two`\n- three\n\n<!--STOP_no_lint MD038-->\n\nend\n');
  });
  it('adds the rule to the markers already around the block, and never repeats them', () => {
    const v = fakeView('# T\n\nUse ` code` and *x*.\n');
    expect(disableRuleAt(v, 3, 'MD038', markers)).toBe(true);
    expect(disableRuleAt(v, 5, 'MD049', markers)).toBe(true);
    expect(disableRuleAt(v, 5, 'MD049', markers)).toBe(false);
    expect(v.state.doc.toString()).toBe('# T\n\n<!--START_no_lint MD038 MD049-->\n\nUse ` code` and *x*.\n\n<!--STOP_no_lint MD038 MD049-->\n');
  });
  it('puts the markers around the whole group of quotes, not on the blank line between them (MD028)', () => {
    const v = fakeView('# T\n\n> a\n> b\n\n> c\n\n> d\n\nend\n');
    disableRuleAt(v, 5, 'MD028', markers);
    expect(v.state.doc.toString()).toBe(
      '# T\n\n<!--START_no_lint MD028-->\n\n> a\n> b\n\n> c\n\n> d\n\n<!--STOP_no_lint MD028-->\n\nend\n');
    const w = fakeView('# T\n\n> a\n\n> b\n\n> c\n');
    disableRuleAt(w, 6, 'MD028', markers);
    expect(w.state.doc.toString()).toBe('# T\n\n<!--START_no_lint MD028-->\n\n> a\n\n> b\n\n> c\n\n<!--STOP_no_lint MD028-->\n');
  });
  it('adds the blank lines a paragraph touching other text needs', () => {
    const v = fakeView('# T\nUse ` code`.\n');
    disableRuleAt(v, 2, 'MD038', markers);
    expect(v.state.doc.toString()).toBe('# T\n\n<!--START_no_lint MD038-->\n\nUse ` code`.\n\n<!--STOP_no_lint MD038-->\n');
  });
});

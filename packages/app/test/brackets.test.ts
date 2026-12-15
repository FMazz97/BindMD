import { closeBrackets, insertBracket } from '@codemirror/autocomplete';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { EditorSelection, EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { MD_BRACKETS, quoteAfterQuote } from '../src/renderer/src/editor/formatting';

/** Text after typing `chars` at `at` (or over the selection `at`-`to`) with the editor's settings; | marks the cursor */
function type(doc: string, chars: string, at: number, to = at) {
  let state = EditorState.create({
    doc, selection: EditorSelection.single(at, to),
    extensions: [markdown({ base: markdownLanguage }), closeBrackets(),
      EditorState.languageData.of(() => [{ closeBrackets: { brackets: MD_BRACKETS } }])],
  });
  for (const ch of chars) {
    const own = quoteAfterQuote(state, ch);
    const tr = own ? state.update(own) : insertBracket(state, ch);
    state = tr ? tr.state : state.update(state.replaceSelection(ch)).state;
  }
  const h = state.selection.main.head;
  return state.sliceDoc(0, h) + '|' + state.sliceDoc(h);
}

describe('closing quotes and backticks', () => {
  it('leaves the apostrophe alone after a letter', () => {
    expect(type('l', "'", 1)).toBe("l'|");
    expect(type('po', "'", 2)).toBe("po'|");
  });
  it('pairs the single quote after a space, at the start and around a selection', () => {
    expect(type('a ', "'", 2)).toBe("a '|'");
    expect(type('', "'", 0)).toBe("'|'");
    expect(type('a word', "'", 2, 6)).toBe("a 'word|'");
  });
  it('closes the backtick like a bracket, and steps over the closing one', () => {
    expect(type('a ', '`', 2)).toBe('a `|`');
    expect(type('a ', '`x`', 2)).toBe('a `x`|');
    expect(type('a ', '``x``', 2)).toBe('a ``x``|');
  });
  it('closes the tilde the same way, and wraps a selection with it', () => {
    expect(type('a ', '~', 2)).toBe('a ~|~');
    expect(type('a ', '~~x~~', 2)).toBe('a ~~x~~|');
    expect(type('a~', '~', 2)).toBe('a~~|');
    expect(type('a word', '~', 2, 6)).toBe('a ~word|~');
  });
  it('still lets a code fence be typed', () => {
    expect(type('', '```', 0)).toBe('```|');
    expect(type('', '~~~', 0)).toBe('~~~|');
  });
});

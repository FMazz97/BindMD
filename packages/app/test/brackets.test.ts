import { closeBrackets, insertBracket } from '@codemirror/autocomplete';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { EditorSelection, EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { emphasisBackspace, emphasisInput, MD_BRACKETS, quoteAfterQuote } from '../src/renderer/src/editor/formatting';

/** Text after typing `chars` at `at` (or over the selection `at`-`to`) with the editor's settings; | marks the cursor */
function type(doc: string, chars: string, at: number, to = at) {
  let state = EditorState.create({
    doc, selection: EditorSelection.single(at, to),
    extensions: [markdown({ base: markdownLanguage }), closeBrackets(),
      EditorState.languageData.of(() => [{ closeBrackets: { brackets: MD_BRACKETS } }])],
  });
  for (const ch of chars) {
    const own = emphasisInput(state, ch) ?? quoteAfterQuote(state, ch);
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
  it('opens the strikethrough ~~ with one tilde, and two typed give the same', () => {
    expect(type('a ', '~', 2)).toBe('a ~~|~~');
    expect(type('a ', '~~', 2)).toBe('a ~~|~~');
    expect(type('a ', '~x', 2)).toBe('a ~~x|~~');
    expect(type('a ', '~~x~~', 2)).toBe('a ~~x~~|');
    expect(type('', '~x~~', 0)).toBe('~~x~~|');
    expect(type('a~', '~', 2)).toBe('a~~|');
  });
  it('still lets a code fence be typed', () => {
    expect(type('', '```', 0)).toBe('```|');
    expect(type('', '~~~', 0)).toBe('~~~|');
  });
});

/** Text after Backspace at the | of `doc` */
function backspace(doc: string) {
  const at = doc.indexOf('|');
  let state = EditorState.create({ doc: doc.replace('|', ''), selection: EditorSelection.cursor(at), extensions: [markdown({ base: markdownLanguage })] });
  emphasisBackspace({ state, dispatch: (tr) => { state = tr.state; } });
  const h = state.selection.main.head;
  return state.sliceDoc(0, h) + '|' + state.sliceDoc(h);
}

describe('emphasis marks * _ ~', () => {
  it('make a pair with the cursor inside, longer when typed again', () => {
    expect(type('', '*', 0)).toBe('*|*');
    expect(type('a ', '**', 2)).toBe('a **|**');
    expect(type('a ', '***', 2)).toBe('a ***|***');
    expect(type('a ', '_', 2)).toBe('a _|_');
    expect(type('a ', '__', 2)).toBe('a __|__');
    expect(type('(', '*', 1)).toBe('(*|*');
  });
  it('step over the closing marks after the text', () => {
    expect(type('a ', '*x*', 2)).toBe('a *x*|');
    expect(type('', '**Nota:** b', 0)).toBe('**Nota:** b|');
    expect(type('a ', '__x__', 2)).toBe('a __x__|');
    expect(type('a ', '***x***', 2)).toBe('a ***x***|');
  });
  it('keep a list item, a thematic break and a fence', () => {
    expect(type('', '* item', 0)).toBe('* item|');
    expect(type('  ', '* ', 2)).toBe('  * |');
    expect(type('', '****', 0)).toBe('****|');
    expect(type('', '~~~', 0)).toBe('~~~|');
    expect(type('', '```', 0)).toBe('```|');
  });
  it('stay alone after or before a letter or a digit', () => {
    expect(type('nome', '_file', 4)).toBe('nome_file|');
    expect(type('2', '*3', 1)).toBe('2*3|');
    expect(type('a word', '*', 2)).toBe('a *|word');
    expect(type('foo**bar**', '*', 3)).toBe('foo*|**bar**');
  });
  it('a space in an empty pair removes the closing half', () => {
    expect(type('a ', '* b', 2)).toBe('a * b|');
    expect(type('a ', '** ', 2)).toBe('a ** |');
  });
  it('are plain characters in code', () => {
    expect(type('```\n\n```', '*', 4)).toBe('```\n*|\n```');
    expect(type('a `b c`', '*', 4)).toBe('a `b*| c`');
  });
  it('Backspace in an empty pair removes one mark on each side', () => {
    expect(backspace('a **|**')).toBe('a *|*');
    expect(backspace('a *|*')).toBe('a |');
    expect(backspace('a *x|*')).toBe('a *x|*');
    expect(backspace('a ~~|~~')).toBe('a |');
  });
});

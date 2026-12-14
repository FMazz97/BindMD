import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { EditorSelection, EditorState, type TransactionSpec } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { describe, expect, it } from 'vitest';
import { imageAt, imageMarkup, insertImage, type ImageSpec } from '../src/renderer/src/editor/images';

function fakeView(doc: string, anchor = 0) {
  const v = {
    state: EditorState.create({ doc, selection: EditorSelection.single(anchor), extensions: markdown({ base: markdownLanguage }) }),
    dispatch(spec: TransactionSpec) { v.state = v.state.update(spec).state; },
    focus() {},
  };
  return v as unknown as EditorView & { state: EditorState };
}

const M = { start: 'START_no_lint', stop: 'STOP_no_lint' };
const spec = (s: Partial<ImageSpec>): ImageSpec => ({ src: 'img/a b.png', alt: 'Logo', align: 'left', width: '', height: '', caption: '', ...s });

describe('images', () => {
  it('plain Markdown without size or caption on the left, HTML otherwise', () => {
    expect(imageMarkup(spec({})).text).toBe('![Logo](<img/a b.png>)');
    expect(imageMarkup(spec({ src: 'img/a.png' })).text).toBe('![Logo](img/a.png)');
    expect(imageMarkup(spec({ align: 'center', width: '50%', alt: 'A "b"' })).text)
      .toBe('<p align="center">\n  <img src="img/a b.png" alt="A &quot;b&quot;" width="50%">\n</p>');
    expect(imageMarkup(spec({ caption: 'Vista <1>' })).text)
      .toBe('<p align="left">\n  <img src="img/a b.png" alt="Logo"><br>\n  <sub>Vista &lt;1&gt;</sub>\n</p>');
  });
  it('reads back the image under the cursor, also between markers and with a caption', () => {
    const html = 'x\n\n<p align="right">\n  <img src="a.png" alt="A" width="300" height="200">\n</p>\n';
    expect(imageAt(fakeView(html, 6).state)?.spec).toEqual({ src: 'a.png', alt: 'A', align: 'right', width: '300', height: '200', caption: '' });
    const gh = '<!-- markdownlint-disable MD033 -->\n<p align="center">\n  <img\n  src="b.jpg" alt="B" width="550"><br>\n  <sub>Purple (left).</sub>\n</p>\n<!-- markdownlint-enable MD033 -->\n';
    expect(imageAt(fakeView(gh, 40).state)?.spec).toEqual({ src: 'b.jpg', alt: 'B', align: 'center', width: '550', height: '', caption: 'Purple (left).' });
    const md = 'Testo ![A \\[1\\]](img/a%20b.png) fine';
    expect(imageAt(fakeView(md, 10).state)?.spec).toEqual({ src: 'img/a b.png', alt: 'A [1]', align: 'left', width: '', height: '', caption: '' });
    expect(imageAt(fakeView('![A](<img/a b.png>)', 5).state)?.spec.src).toBe('img/a b.png');
    expect(imageAt(fakeView('solo testo', 3).state)).toBeNull();
  });
  it('a block goes on lines of its own, with blank lines, between the MD033 markers', () => {
    const v = fakeView('Testo\nAltro\n', 2);
    insertImage(v, spec({ align: 'center' }), null, M);
    expect(v.state.doc.toString()).toBe('Testo\n\n<!--START_no_lint MD033-->\n<p align="center">\n  <img src="img/a b.png" alt="Logo">\n</p>\n<!--STOP_no_lint MD033-->\n\nAltro\n');
  });
  it('editing keeps the markers of a block; back to Markdown they go with it', () => {
    const v = fakeView('![Logo](a.png)\n', 3);
    insertImage(v, spec({ src: 'a.png', width: '200' }), imageAt(v.state), M);
    const block = '<p align="left">\n  <img src="a.png" alt="Logo" width="200">\n</p>';
    expect(v.state.doc.toString()).toBe(`<!--START_no_lint MD033-->\n${block}\n<!--STOP_no_lint MD033-->\n`);
    v.dispatch({ selection: { anchor: 45 } });
    insertImage(v, spec({ src: 'a.png', width: '300' }), imageAt(v.state), M);
    expect(v.state.doc.toString()).toBe(`<!--START_no_lint MD033-->\n${block.replace('200', '300')}\n<!--STOP_no_lint MD033-->\n`);
    insertImage(v, spec({ src: 'a.png' }), imageAt(v.state), M);
    expect(v.state.doc.toString()).toBe('![Logo](a.png)\n');
  });
});

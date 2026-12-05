import { describe, expect, it } from 'vitest';
import { checkDetails } from '../src/lint/details.js';
import { lintMarkdown } from '../src/lint/lint.js';

const codes = (md: string) => checkDetails(md, 'a.md').map((w) => `${w.code}@${w.line}`);

describe('details blank lines', () => {
  it('accepts a well formed section', () => {
    expect(codes('Testo\n<details>\n<summary>T</summary>\n\n**a**\n</details>\n\nDopo\n')).toEqual([]);
  });
  it('wants a blank line after the summary, with its fix', () => {
    const [w] = checkDetails('<details>\n<summary>T</summary>\n**a**\n\n</details>\n', 'a.md');
    expect(w.code).toBe('detailsBlankAfterOpen');
    expect(w.line).toBe(3);
    expect(w.fix).toEqual({ line: 2, text: '<summary>T</summary>\n', expect: '<summary>T</summary>' });
  });
  it('wants a blank line after <details> without a summary, and after </details>', () => {
    expect(codes('<details>\ntesto\n\n</details>\ndopo\n')).toEqual(['detailsBlankAfterOpen@2', 'detailsBlankAfterClose@5']);
  });
  it('a summary over more lines, a section on one line, a section not closed', () => {
    expect(codes('<details>\n<summary>\nT\n</summary>\n\nx\n</details>\n')).toEqual([]);
    expect(codes('<details><summary>T</summary>x</details>\ndopo\n')).toEqual(['detailsBlankAfterClose@2']);
    expect(codes('<details>\n<summary>T</summary>\n\nx\n')).toEqual(['detailsNotClosed@1']);
  });
  it('the section written by the button gives no warning, even with MD033 on', () => {
    const md = '# T\n\n<!--START_no_lint MD033-->\n<details>\n<summary>Dettagli</summary>\n\nContenuto\n\n</details>\n<!--STOP_no_lint MD033-->\n\nDopo <b>x</b>\n';
    expect(codes(md)).toEqual([]);
    const lint = lintMarkdown(md, 'a.md', { appRules: { MD033: true }, markers: { start: 'START_no_lint', stop: 'STOP_no_lint' } });
    expect(lint.map((w) => `${w.rule}@${w.line}`)).toEqual(['MD033@12']);
  });
  it('skips code blocks', () => {
    expect(codes('```html\n<details>\ntesto\n```\n')).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import { formatMarkdown } from '../src/lint/format.js';

describe('formatMarkdown', () => {
  it('adds blank lines around headings, lists, code blocks and tables, and the final newline', () => {
    const src = '# Title\n## Sub\ntext\n* a\n* b\n```js\nx\n```\n|a|b|\n|---|---|\n|1|2|\n\nend';
    expect(formatMarkdown(src)).toBe('# Title\n\n## Sub\n\ntext\n\n- a\n- b\n\n```js\nx\n```\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\nend\n');
  });
  it('fixes spaces and emphasis markers but never changes the words', () => {
    const src = '#Heading:\n\nSome *italic* and __bold__ text.   \n\n\n\nA [ link ](http://x) and ** spaced **.\n';
    const out = formatMarkdown(src);
    expect(out).toContain('# Heading:');
    expect(out).toContain('_italic_ and **bold** text.');
    expect(out).toContain('[link](http://x)');
    expect(out).not.toMatch(/\n\n\n/);
  });
  it('leaves the no-lint zones and the code alone, and keeps CRLF', () => {
    const src = '# T\r\n<!-- START_no_lint -->\r\n* keep\r\n<!-- STOP_no_lint -->\r\n\r\n```\r\n\tcode\r\n```\r\n';
    const out = formatMarkdown(src, { markers: { start: 'START_no_lint', stop: 'STOP_no_lint' } });
    expect(out).toContain('* keep\r\n');
    expect(out).toContain('\tcode');
    expect(out).not.toMatch(/[^\r]\n/);
  });
  it('keeps the <!--bindmd block as it is', () => {
    const src = '<!--bindmd\ntitle: "X"      # comment\n-->\n# T\n';
    expect(formatMarkdown(src)).toBe(src);
  });
});

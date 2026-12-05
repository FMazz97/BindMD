// Blank lines of the collapsible sections (<details>): Pandoc (gfm) reads an HTML block up to the first blank line, so
//  - the text right under <details> / <summary>…</summary> stays raw text: **bold** is printed with its asterisks;
//  - the text right under </details> becomes part of the block, also as raw text.
// Each warning carries the fix (a blank line). A blank line before </details> is not needed: the tag ends a paragraph.
// Code (fenced blocks, `spans`) and HTML comments are skipped.
import type { Warning } from '../types.js';
import { maskedLines } from './links.js';

const OPEN_RE = /^\s{0,3}<details(?:\s[^>]*)?>/i;
const CLOSE_RE = /^\s{0,3}<\/details\s*>/i;

/** Warnings about the blank lines around and inside the <details> sections of one text. */
export function checkDetails(text: string, file: string | undefined): Warning[] {
  const raw = text.replace(/\r\n/g, '\n').split('\n');
  const lines = maskedLines(text);
  const out: Warning[] = [];
  const blank = (i: number) => i >= lines.length || !lines[i].trim();
  const warn = (code: string, line: number, fixLine: number, fixText: string, message: string) => {
    out.push({
      source: 'lint', severity: 'warning', file, line: line + 1, code, args: [], message,
      fix: { line: fixLine + 1, text: fixText, expect: raw[fixLine] },
    });
  };
  const open: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const afterClose = (at: number) => {
      if (!blank(at + 1) && !OPEN_RE.test(lines[at + 1])) {
        warn('detailsBlankAfterClose', at + 1, at, raw[at] + '\n',
          'a blank line is needed after </details>: without it the text below is not read as Markdown');
      }
    };
    if (OPEN_RE.test(line)) {
      // the opening ends with </summary> when there is a summary (on this line or from the next one), else here
      let end = i;
      const summaryAt = /<summary/i.test(line) ? i : !blank(i + 1) && /^\s*<summary/i.test(lines[i + 1]) ? i + 1 : -1;
      if (summaryAt >= 0) {
        let j = summaryAt;
        while (j < lines.length && !/<\/summary\s*>/i.test(lines[j])) j++;
        end = j < lines.length ? j : summaryAt;
      }
      if (/<\/details\s*>/i.test(lines[end])) {
        // the whole section on its line(s): <details><summary>…</summary>…</details>
        afterClose(end);
      } else {
        open.push(i);
        if (!blank(end + 1) && !CLOSE_RE.test(lines[end + 1])) {
          warn('detailsBlankAfterOpen', end + 1, end, raw[end] + '\n',
            'a blank line is needed after the opening of the collapsible section: without it the text below is not read as Markdown');
        }
      }
      i = end;
      continue;
    }
    if (CLOSE_RE.test(line)) {
      open.pop();
      afterClose(i);
    }
  }
  for (const i of open) {
    out.push({
      source: 'lint', severity: 'warning', file, line: i + 1, code: 'detailsNotClosed', args: [],
      message: '<details> without </details>: the section goes on to the end of the file',
    });
  }
  return out;
}

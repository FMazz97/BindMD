import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { convertMarkers, lintMarkdown, NATIVE_MARKERS, translateMarkers } from '../src/lint/lint.js';
import { formatMarkdown } from '../src/lint/format.js';
import { anchorsOf, checkLinks, headingSlug, maskedLines } from '../src/lint/links.js';
import { checkFile, checkProject, fixFile, fixKind } from '../src/lint/check.js';
import { loadProject } from '../src/project/project.js';

const markers = { start: 'START_no_lint', stop: 'STOP_no_lint' };

describe('markdownlint warnings', () => {
  it('reports a rule with its position and the fixed line', () => {
    const [w] = lintMarkdown('# T\n\nUse ` code` here.\n', 'a.md');
    expect(w).toMatchObject({ source: 'lint', rule: 'MD038', line: 3, file: 'a.md', code: 'lint' });
    expect(w.fix).toEqual({ line: 3, text: 'Use `code` here.', expect: 'Use ` code` here.' });
  });
  it('turns off the rules named by the markers, and only those, between them', () => {
    const md = '# T\n\n<!--START_no_lint MD038-->\n\nUse ` code` and ** x ** here.\n\n<!--STOP_no_lint MD038-->\n\nAgain ` code`.\n';
    const rules = lintMarkdown(md, 'a.md', { markers }).map((w) => `${w.rule}:${w.line}`);
    expect(rules).not.toContain('MD038:5');
    expect(rules).toContain('MD037:5');
    expect(rules).toContain('MD038:9');
  });
  it('markers without rules turn off everything; line numbers do not move', () => {
    const t = translateMarkers('a\n<!-- START_no_lint -->\nb\n<!--STOP_no_lint-->\n', markers);
    expect(t.text).toBe('a\n<!-- markdownlint-disable -->\nb\n<!-- markdownlint-enable -->\n');
    expect([...t.markerLines]).toEqual([2, 4]);
  });
  it('STOP does not turn on the rules that are off by default (line length)', () => {
    const long = 'x '.repeat(100);
    const md = `# T\n\n<!--START_no_lint MD013-->\n\n${long}\n\n<!--STOP_no_lint MD013-->\n\n${long}\n\n<!--START_no_lint-->\n\ny\n\n<!--STOP_no_lint-->\n\n${long}\n`;
    expect(lintMarkdown(md, 'a.md', { markers }).filter((w) => w.rule === 'MD013')).toEqual([]);
  });
  it('recognizes START_no_lint and markdownlint comments always, custom markers too', () => {
    const md = '# T\n\n<!--OFF MD038-->\n\nA ` x`.\n\n<!--ON MD038-->\n\n<!--START_no_lint MD038-->\n\nB ` x`.\n\n<!--STOP_no_lint MD038-->\n\n'
      + '<!-- markdownlint-disable MD038 -->\n\nC ` x`.\n\n<!-- markdownlint-enable MD038 -->\n\nD ` x`.\n';
    const rules = lintMarkdown(md, 'a.md', { markers: { start: 'OFF', stop: 'ON' } }).map((w) => `${w.rule}:${w.line}`);
    expect(rules).toEqual(['MD038:21']);
  });
  it('"markdownlint-enable MD033" does not turn on MD033, off by default', () => {
    const md = '# T\n\n<!-- markdownlint-disable MD033 -->\n<details>\n<summary>S</summary>\n\nText.\n\n</details>\n<!-- markdownlint-enable MD033 -->\n\nA <b>bold</b> word.\n';
    expect(lintMarkdown(md, 'a.md').map((w) => w.rule)).toEqual([]);
  });
  it('markers written inside code are text', () => {
    const md = 'Use `<!--START_no_lint MD038-->` and `<!--STOP_no_lint-->`.\n\n```\n<!--START_no_lint-->\n```\n';
    expect(translateMarkers(md, markers).text).toBe(md);
    const long = 'x '.repeat(100) + 'x';
    expect(lintMarkdown(`# T\n\n\`<!--START_no_lint MD013-->\` … \`<!--STOP_no_lint MD013-->\`\n\n${long}\n`, 'a.md', { markers })
      .map((w) => w.rule)).toEqual([]);
  });
  it('fixes both markers of an emphasis at once', () => {
    const ws = lintMarkdown('# T\n\nSome *italic* text.\n', 'a.md');
    expect(ws.map((w) => w.rule)).toEqual(['MD049']);   // one warning for the two markers, spanning the emphasis
    expect(ws[0]).toMatchObject({ column: 6, length: 8 });
    expect(ws[0].fix?.text).toBe('Some _italic_ text.');
  });
  it('gives one warning per emphasis, each fixing only its own', () => {
    const ws = lintMarkdown('# T\n\nFont *variabili* e *statici* qui.\n', 'a.md');
    expect(ws.map((w) => [w.rule, w.column, w.length])).toEqual([['MD049', 6, 11], ['MD049', 20, 9]]);
    expect(ws[0].fix?.text).toBe('Font _variabili_ e *statici* qui.');
    expect(ws[1].fix?.text).toBe('Font *variabili* e _statici_ qui.');
  });
  it('follows the app settings below the project files', () => {
    const md = '# T\n\nSome *italic* text.\n';
    expect(lintMarkdown(md, 'a.md', { appRules: { MD049: false } })).toEqual([]);
    expect(lintMarkdown(md, 'a.md', { appRules: { MD049: false }, fileRules: { MD049: { style: 'underscore' } } }).length).toBe(1);
    expect(lintMarkdown('# T\n\n' + 'x '.repeat(100) + 'x\n', 'a.md', { appRules: { MD013: true } }).map((w) => w.rule)).toEqual(['MD013']);
  });
  it('follows lint.rules over the defaults', () => {
    expect(lintMarkdown('# T\n\nUse ` code`.\n', 'a.md', { rules: { MD038: false } })).toEqual([]);
  });
  it('wants a first-level heading first (MD041), after the <!--bindmd block too', () => {
    expect(lintMarkdown('<!--bindmd\ntitle: x\n-->\n\n# Title\n\nText.\n', 'a.md')).toEqual([]);
    expect(lintMarkdown('Text.\n\n# Title\n', 'a.md').map((w) => w.rule)).toEqual(['MD041']);
  });
});

describe('anchors', () => {
  it('makes heading identifiers as Pandoc and GitHub do', () => {
    expect(headingSlug('1. Disposizioni preliminari e installazione')).toBe('1-disposizioni-preliminari-e-installazione');
    expect(headingSlug('Usare `bindmd.yaml` e **altro**!')).toBe('usare-bindmdyaml-e-altro');
    expect(headingSlug('snake_case _enfasi_')).toBe('snake_case-enfasi');
    expect([...anchorsOf('# A\n\n## A\n\nTitolo\n======\n\n```\n# not a heading\n```\n<a id="x"></a>\n')])
      .toEqual(['a', 'a-1', 'titolo', 'x']);
  });
  it('masks code and comments without moving the columns', () => {
    const src = 'a `[x](y)` b <!-- [z](w) --> c';
    const [m] = maskedLines(src);
    expect(m.length).toBe(src.length);
    expect(m).toMatch(/^a +b +c$/);
  });
});

describe('links', () => {
  let root: string;
  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'bindmd-links-'));
    mkdirSync(join(root, 'docs'));
    writeFileSync(join(root, 'README.md'), '# Readme\n\n## Uso\n');
    writeFileSync(join(root, 'docs', 'b.md'), '# B\n');
    writeFileSync(join(root, 'img.png'), '');
  });
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  const ctx = (exported: string[] | null) => ({ root, file: 'docs/a.md', exported: exported && new Set(exported) });

  it('finds missing files, anchors and images, and skips web links and code', () => {
    const md = [
      '# A', '',
      '[ok](../README.md#uso) [bad](../README.md#nope) [none](missing.md) [web](https://x.y/z.md)',
      '![img](../img.png) ![no](../nope.png) `[code](missing.md)` [self](#a) [self-bad](#zz)',
      '[ref]: ./c.md',
    ].join('\n');
    const ws = checkLinks(md, ctx(['README.md', 'docs/a.md', 'docs/b.md']));
    expect(ws.map((w) => `${w.code}:${w.line}:${w.args?.[0]}`)).toEqual([
      'linkAnchorMissing:3:nope', 'linkFileMissing:3:missing.md', 'imageMissing:4:../nope.png', 'linkAnchorMissing:4:zz',
      'linkFileMissing:5:./c.md',
    ]);
    const bad = ws.find((w) => w.code === 'linkFileMissing')!;
    expect(md.split('\n')[2].slice(bad.column! - 1, bad.column! - 1 + bad.length!)).toBe('missing.md');
  });
  it('tells about links to files that are not in the PDF (project only)', () => {
    expect(checkLinks('[b](b.md)', ctx(['docs/a.md'])).map((w) => [w.code, w.severity])).toEqual([['linkNotExported', 'info']]);
    expect(checkLinks('[b](b.md)', ctx(null))).toEqual([]);
  });
  it('checks every file of a project', async () => {
    writeFileSync(join(root, 'docs', 'a.md'), '# A\n\n[x](nope.md)\n\nUse ` code`.\n');
    const p = await loadProject(root);
    const ws = await checkProject(p, { markdownlint: true });
    expect(ws.map((w) => `${w.file}:${w.code}:${w.rule ?? ''}`)).toEqual(['docs/a.md:linkFileMissing:', 'docs/a.md:lint:MD038']);
    expect((await checkProject(p, { markdownlint: false })).map((w) => w.code)).toEqual(['linkFileMissing']);
  });
  it('text files (.txt) get the link checks but not markdownlint', async () => {
    const p = await loadProject(root);
    expect(checkFile(p, 'note.txt', 'Use ` code` and [x](nope.md).\n', { markdownlint: true }).map((w) => w.code)).toEqual(['linkFileMissing']);
  });
});

describe('converting the markers', () => {
  it('rewrites every known form in the chosen one, rules kept, code untouched', () => {
    const md = ['<!--START_no_lint MD033-->', '<b>x</b>', '<!--STOP_no_lint MD033-->', '', '`<!--START_no_lint-->`', '', '<!-- MYOFF -->', '', '<!-- MYON -->', ''].join('\n');
    const out = convertMarkers(md, NATIVE_MARKERS, { start: 'MYOFF', stop: 'MYON' });
    expect(out.split('\n')).toEqual(['<!-- markdownlint-disable MD033 -->', '<b>x</b>', '<!-- markdownlint-enable MD033 -->', '', '`<!--START_no_lint-->`', '', '<!-- markdownlint-disable -->', '', '<!-- markdownlint-enable -->', '']);
    expect(convertMarkers(out, markers)).toBe(md.replace('<!-- MYOFF -->', '<!--START_no_lint-->').replace('<!-- MYON -->', '<!--STOP_no_lint-->'));
  });
  it('"Format" uses the chosen form', () => {
    expect(formatMarkdown('# T\n\n<!--START_no_lint MD033-->\n<b>x</b>\n<!--STOP_no_lint MD033-->\n', { writeMarkers: NATIVE_MARKERS }))
      .toBe('# T\n\n<!-- markdownlint-disable MD033 -->\n<b>x</b>\n<!-- markdownlint-enable MD033 -->\n');
  });
});

describe('fix all', () => {
  it('applies the fixes of the kinds chosen only, in several passes', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bindmd-fix-'));
    writeFileSync(join(dir, 'a.md'), '# A\n');
    const p = await loadProject(dir);
    rmSync(dir, { recursive: true, force: true });
    const md = '# T\nText \n\n\n\n## A\n- [x](nope.md)\n';
    const all = new Set(checkFile(p, 'a.md', md, { markdownlint: true }).filter((w) => w.fix).map(fixKind));
    expect(all.has('MD009')).toBe(true);
    const only9 = fixFile(p, 'a.md', md, new Set(['MD009']), { markdownlint: true });
    expect(only9.text).toBe('# T\nText\n\n\n\n## A\n- [x](nope.md)\n');
    expect(only9.fixed).toBe(1);
    const every = fixFile(p, 'a.md', md, all, { markdownlint: true });
    expect(checkFile(p, 'a.md', every.text, { markdownlint: true }).filter((w) => w.fix)).toEqual([]);
    expect(every.fixed).toBeGreaterThan(2);
  });
});

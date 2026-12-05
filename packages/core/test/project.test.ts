import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { defaultPdfName, firstHeading, loadProject, safeFileName, withSettings } from '../src/project/project.js';
import { normalizeConfig } from '../src/config/schema.js';
import { blockingProblems } from '../src/build/geometry.js';
import { expandFiles, makeExcluder, scanMarkdown } from '../src/project/scan.js';
import { opensAsProject } from '../src/config/load.js';
import { alignConfig } from '../src/config/align.js';
import type { Warning } from '../src/types.js';

let root: string;
const write = (rel: string, text = '# x\n') => {
  const p = join(root, rel);
  mkdirSync(join(p, '..'), { recursive: true });
  writeFileSync(p, text);
};

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'bindmd-test-'));
  write('README.md', '<!--bindmd\n# Settings\ntitle: From block\n-->\n# Readme title\n');
  write('zeta.md');
  write('Alpha.md');
  write('notes.txt', 'not markdown');
  write('chapters/10-ten.md');
  write('chapters/2-two.md');
  write('chapters/index.md');
  write('appendices/A.md');
  write('chapters/deep/x.md');
  write('.hidden/h.md');
  write('node_modules/pkg/readme.md');
  write('drafts/wip.md');
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('scanMarkdown', () => {
  it('orders README first, then files, then folders, naturally, at every level', async () => {
    expect(await scanMarkdown(root)).toEqual([
      'README.md', 'Alpha.md', 'zeta.md',
      'appendices/A.md',
      'chapters/index.md', 'chapters/2-two.md', 'chapters/10-ten.md', 'chapters/deep/x.md',
      'drafts/wip.md',
    ]);
  });
  it('applies gitignore-like exclusions', async () => {
    const files = await scanMarkdown(root, ['drafts/', 'zeta.md', 'chapters/deep']);
    expect(files).not.toContain('drafts/wip.md');
    expect(files).not.toContain('zeta.md');
    expect(files).not.toContain('chapters/deep/x.md');
    expect(files).toContain('chapters/2-two.md');
  });
});

describe('makeExcluder', () => {
  it('matches names at any depth when the pattern has no slash', () => {
    const ex = makeExcluder(['*.draft.md']);
    expect(ex('a/b/c.draft.md', false)).toBe(true);
    expect(ex('c.md', false)).toBe(false);
  });
});

describe('expandFiles', () => {
  it('keeps the order of the list and sorts pattern matches naturally', async () => {
    const w: Warning[] = [];
    const files = await expandFiles(root, ['README.md', 'chapters/*.md', 'appendices/*.md', 'README.md'], [], w);
    expect(files).toEqual(['README.md', 'chapters/2-two.md', 'chapters/10-ten.md', 'chapters/index.md', 'appendices/A.md']);
    expect(w).toEqual([]);
  });
  it('supports ** and reports missing files and non-Markdown files', async () => {
    const w: Warning[] = [];
    const files = await expandFiles(root, ['chapters/**/*.md', 'missing.md', 'notes.txt', 'none/*.md', 'chapters/x.docx'], [], w);
    expect(files).toContain('chapters/deep/x.md');
    expect(files).toContain('notes.txt');   // text files are accepted when listed by name
    expect(w.map((x) => x.code)).toEqual(['filesNotFound', 'filesNoMatch', 'filesNotMarkdown']);
  });
});

describe('loadProject', () => {
  it('reads the configuration from the README block', async () => {
    const p = await loadProject(root);
    expect(p.configSource.kind).toBe('comment');
    expect(p.title).toBe('From block');
    expect(p.singleFile).toBe(false);
  });
  it('opens a single file alone, with the title from its first heading', async () => {
    const p = await loadProject(join(root, 'chapters', '2-two.md'));
    expect(p.singleFile).toBe(true);
    expect(p.files).toEqual(['2-two.md']);
    expect(p.title).toBe('x');
  });
  it('opens the folder of a file as a project on request', async () => {
    const p = await loadProject(join(root, 'README.md'), { asProject: true });
    expect(p.singleFile).toBe(false);
    expect(p.files[0]).toBe('README.md');
  });
  it('takes the language of the document from the app when the configuration has none', async () => {
    expect((await loadProject(root, { lang: 'it' })).lang).toBe('it');
    expect((await loadProject(root)).lang).toBe('en');
    const p = await withSettings(await loadProject(root, { lang: 'it' }), { lang: 'en' });
    expect(p.lang).toBe('en');
    expect((await withSettings(p, { lang: '' })).lang).toBe('it');
  });
});

describe('blockingProblems', () => {
  it('stops the export when the page number takes a position with text', async () => {
    const c = normalizeConfig({ footer: { pageNumber: 'right', right: 'Draft' } }, '').config;
    const problems = await blockingProblems(c, root);
    expect(problems.map((w) => [w.code, w.severity])).toEqual([['footerNumberHidesText', 'error']]);
    expect(await blockingProblems(normalizeConfig({}, '').config, root)).toEqual([]);
  });
});

describe('firstHeading', () => {
  it('skips comments (the YAML comment line of the block) and code blocks', () => {
    const md = '<!--bindmd\n# not a title\n-->\n```md\n# not a title either\n```\n# Real title #\n';
    expect(firstHeading(md)).toBe('Real title');
  });
  it('reads a heading on the first line of a file with BOM', () => {
    expect(firstHeading('﻿# Readme\n\nText.\n')).toBe('Readme');
  });
});

describe('defaultPdfName', () => {
  it('builds <Title>_<Version>.pdf with safe characters', () => {
    const p = { title: 'My Guide: part 1/2', version: 'v1.0', config: { output: '', outputUnderscore: false } } as never;
    expect(defaultPdfName(p)).toBe('My Guide_part 1_2_v1.0.pdf');
  });
  it('turns spaces into "_" when asked', () => {
    const p = { title: 'My  Guide: part 1/2', version: 'v1.0', config: { output: '', outputUnderscore: true } } as never;
    expect(defaultPdfName(p)).toBe('My_Guide_part_1_2_v1.0.pdf');
  });
  it('makes the name of "output" safe as well, and adds .pdf', () => {
    const p = { title: 'T', version: '', config: { output: 'sub\\Rapporto "finale".', outputUnderscore: false } } as never;
    expect(defaultPdfName(p)).toBe('Rapporto_finale_.pdf');
    const q = { title: 'T', version: '', config: { output: 'con.pdf', outputUnderscore: false } } as never;
    expect(defaultPdfName(q)).toBe('_con.pdf');
  });
});

describe('safeFileName', () => {
  it('removes dots and spaces at the ends and characters invalid on Windows', () => {
    expect(safeFileName('  a<b>c|d?.  ')).toBe('a_b_c_d_');
    expect(safeFileName('a  b\tc')).toBe('a b_c');
  });
});

describe('opensAsProject', () => {
  let dir: string;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'bindmd-open-'));
    const block = '<!--bindmd\ntitle: X\n-->\n# H\n';
    writeFileSync(join(dir, 'README.md'), block);
    writeFileSync(join(dir, 'nota.md'), block);
    writeFileSync(join(dir, 'plain.md'), '# Plain\n');
    mkdirSync(join(dir, 'withyaml'));
    writeFileSync(join(dir, 'withyaml', 'bindmd.yaml'), 'title: Y\n');
    writeFileSync(join(dir, 'withyaml', 'a.md'), '# A\n');
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('opens the folder when README.md has a block', async () => {
    expect(await opensAsProject(join(dir, 'README.md'), dir)).toBe(true);
  });
  it('opens the folder from LEGGIMI.md and indice.md too', async () => {
    writeFileSync(join(dir, 'LEGGIMI.md'), '<!--bindmd\ntitle: X\n-->\n');
    writeFileSync(join(dir, 'indice.md'), '<!--bindmd\ntitle: X\n-->\n');
    expect(await opensAsProject(join(dir, 'LEGGIMI.md'), dir)).toBe(true);
    expect(await opensAsProject(join(dir, 'indice.md'), dir)).toBe(true);
  });
  it('keeps any other file with a block as a single file', async () => {
    expect(await opensAsProject(join(dir, 'nota.md'), dir)).toBe(false);
    expect(await opensAsProject(join(dir, 'plain.md'), dir)).toBe(false);
  });
  it('opens the folder when bindmd.yaml is next to the file', async () => {
    expect(await opensAsProject(join(dir, 'withyaml', 'a.md'), join(dir, 'withyaml'))).toBe(true);
  });
});

describe('configuration hierarchy', () => {
  let dir: string;
  const w = (rel: string, text: string) => { mkdirSync(join(dir, rel, '..'), { recursive: true }); writeFileSync(join(dir, rel), text); };
  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'bindmd-layers-')); });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('merges key by key: bindmd.yaml, then the main file, then the files in print order', async () => {
    w('bindmd.yaml', 'title: From yaml\n');
    w('LEGGIMI.md', '<!--bindmd\ntitle: From leggimi\nauthor: Leggimi\n-->\n# L\n');
    w('a.md', '<!--bindmd\nauthor: A\nsubtitle: From a\nheader:\n  logo: img/logo.svg\n-->\n# A\n');
    w('sub/b.md', '<!--bindmd\nsubtitle: From b\nlang: it\nheader:\n  logo: ../img/other.svg\n-->\n# B\n');
    const p = await loadProject(dir);
    expect(p.configLayers.map((l) => [l.level, l.path.slice(dir.length + 1).replace(/\\/g, '/')])).toEqual([
      ['yaml', 'bindmd.yaml'], ['main', 'LEGGIMI.md'], ['file', 'a.md'], ['file', 'sub/b.md'],
    ]);
    expect([p.config.title, p.config.author, p.config.subtitle, p.config.lang]).toEqual(['From yaml', 'Leggimi', 'From a', 'it']);
    // image paths are relative to the file that holds them, made relative to the root
    expect(p.config.header.logo).toBe('img/logo.svg');
    expect(p.configLayers[3].data).toMatchObject({ header: { logo: 'img/other.svg' } });
    expect(p.configMisaligned).toBe(true);
    expect(p.warnings.some((x) => /settings differ/.test(x.message))).toBe(true);
  });

  it('uses the first main file with a block: README, LEGGIMI, index, indice', async () => {
    w('README.md', '# R\n');
    w('index.md', '<!--bindmd\ntitle: From index\n-->\n');
    w('indice.md', '<!--bindmd\ntitle: From indice\n-->\n');
    const p = await loadProject(dir);
    expect(p.config.title).toBe('From index');
    expect(p.configLayers.map((l) => l.level)).toEqual(['main', 'file']);
  });

  it('is aligned when every source holds the same values', async () => {
    w('bindmd.yaml', 'title: T\n');
    w('a.md', '<!--bindmd\ntitle: T\n-->\n');
    expect((await loadProject(dir)).configMisaligned).toBe(false);
  });

  it('warns about a block that is not at the top of its file', async () => {
    w('late.md', '# Late\n\n<!--bindmd\ntitle: Y\n-->\n');
    const p = await loadProject(dir);
    expect(p.config.title).toBe('');
    expect(p.warnings.find((x) => x.file === 'late.md')?.message).toMatch(/top of the file/);
  });

  it('a file opened alone uses only its own block', async () => {
    w('bindmd.yaml', 'title: From yaml\n');
    w('a.md', '<!--bindmd\nauthor: A\n-->\n# A\n');
    const p = await loadProject(join(dir, 'a.md'));
    expect([p.config.title, p.config.author, p.configMisaligned]).toEqual(['', 'A', false]);
  });

  it('aligns every source to the merged values, keeping comments and image paths', async () => {
    w('bindmd.yaml', '# Project\ntitle: From yaml   # main title\n');
    w('README.md', '<!--bindmd\n# --- Document ---\nauthor: R   # who\n-->\r\n# R\r\n');
    w('sub/b.md', '<!--bindmd\nheader:\n  logo: ../img/l.svg   # logo\n-->\n# B\n');
    const p = await loadProject(dir);
    const changed = await alignConfig(p.root, p.configLayers);
    expect(changed.length).toBe(3);
    const yaml = readFileSync(join(dir, 'bindmd.yaml'), 'utf8');
    expect(yaml).toBe('# Project\ntitle: From yaml   # main title\nauthor: R\nheader:\n  logo: img/l.svg\n');
    const readme = readFileSync(join(dir, 'README.md'), 'utf8');
    expect(readme.startsWith('<!--bindmd\r\n# --- Document ---\r\n')).toBe(true);
    expect(readme).toContain('author: R   # who');
    expect(readme).toMatch(/-->\r\n# R\r\n$/);
    expect(readFileSync(join(dir, 'sub/b.md'), 'utf8')).toBe('<!--bindmd\nheader:\n  logo: ../img/l.svg   # logo\ntitle: From yaml\nauthor: R\n-->\n# B\n');
    // a value that differs is replaced in place, keeping its comment
    w('a.md', '<!--bindmd\nheader:\n  left: "{title}"        # left text\n  logo: ""               # image\n-->\n# A\n');
    const p2 = await loadProject(dir);
    await alignConfig(p2.root, p2.configLayers);
    expect(readFileSync(join(dir, 'a.md'), 'utf8')).toContain('  left: "{title}"        # left text\n  logo: img/l.svg               # image\n');
    const again = await loadProject(dir);
    expect(again.configMisaligned).toBe(false);
    expect(again.config.header.logo).toBe('img/l.svg');
    expect(await alignConfig(again.root, again.configLayers)).toEqual([]);
  });
});

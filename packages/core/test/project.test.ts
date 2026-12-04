import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { defaultPdfName, firstHeading, loadProject } from '../src/project/project.js';
import { expandFiles, makeExcluder, scanMarkdown } from '../src/project/scan.js';
import { opensAsProject } from '../src/config/load.js';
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
    const files = await expandFiles(root, ['chapters/**/*.md', 'missing.md', 'notes.txt', 'none/*.md'], [], w);
    expect(files).toContain('chapters/deep/x.md');
    expect(w).toHaveLength(3);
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
});

describe('firstHeading', () => {
  it('skips comments (the YAML comment line of the block) and code blocks', () => {
    const md = '<!--bindmd\n# not a title\n-->\n```md\n# not a title either\n```\n# Real title #\n';
    expect(firstHeading(md)).toBe('Real title');
  });
});

describe('defaultPdfName', () => {
  it('builds <Title>_<Version>.pdf with safe characters', () => {
    const p = { title: 'My Guide: part 1/2', version: 'v1.0', config: { output: '' } } as never;
    expect(defaultPdfName(p)).toBe('My_Guide_part_1_2_v1.0.pdf');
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
  it('keeps any other file with a block as a single file', async () => {
    expect(await opensAsProject(join(dir, 'nota.md'), dir)).toBe(false);
    expect(await opensAsProject(join(dir, 'plain.md'), dir)).toBe(false);
  });
  it('opens the folder when bindmd.yaml is next to the file', async () => {
    expect(await opensAsProject(join(dir, 'withyaml', 'a.md'), join(dir, 'withyaml'))).toBe(true);
  });
});

describe('unused <!--bindmd blocks', () => {
  it('warns about a block in a project file other than README, and about a block not at the top', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bindmd-test-'));
    try {
      writeFileSync(join(dir, 'README.md'), '# Readme\n');
      writeFileSync(join(dir, 'guide.md'), '<!--bindmd\ntitle: X\n-->\n# Guide\n');
      writeFileSync(join(dir, 'late.md'), '# Late\n\n<!--bindmd\ntitle: Y\n-->\n');
      const p = await loadProject(dir);
      const msgs = p.warnings.filter((w) => w.source === 'config').map((w) => `${w.file}: ${w.message.split(':')[0]}`);
      expect(msgs).toEqual(['guide.md: the <!--bindmd block is ignored', 'late.md: the <!--bindmd block is ignored']);
      expect(p.warnings.find((w) => w.file === 'late.md')?.message).toMatch(/top of the file/);
      const single = await loadProject(join(dir, 'guide.md'));
      expect(single.config.title).toBe('X');
      expect(single.warnings.filter((w) => w.source === 'config')).toEqual([]);
      expect((await loadProject(join(dir, 'late.md'))).warnings.some((w) => /top of the file/.test(w.message))).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ConfigTargetNeeded, moveConfig, saveConfig, valuesToWrite } from '../src/config/save.js';
import { removeValues, writeValues } from '../src/config/align.js';
import { existsSync } from 'node:fs';
import { parseDocument } from 'yaml';
import { DEFAULTS } from '../src/config/schema.js';
import { loadProject, settingsFrom, withSettings } from '../src/project/project.js';

const dirs: string[] = [];
function project(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'bindmd-save-'));
  dirs.push(dir);
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(dir, name, '..'), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  return dir;
}
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });

const values = (patch: (c: typeof DEFAULTS) => void) => { const c = structuredClone(DEFAULTS); patch(c); return c as unknown as Record<string, unknown>; };
const COMMENTS = { title: 'title', page: 'page', 'page.size': 'paper size', toc: 'table of contents' };

describe('saving the print settings', () => {
  it('writes only what differs from the defaults (or everything)', () => {
    const v = values((c) => { c.title = 'T'; });
    expect(valuesToWrite(v)).toEqual({ title: 'T' });
    expect(valuesToWrite(values(() => {}))).toEqual({});
    expect(Object.keys(valuesToWrite(values(() => {}), true))).toContain('toc');
  });

  it('only the differences: every other setting leaves the sources, hand comments and unknown keys stay', async () => {
    const dir = project({
      'README.md': '# Doc\n',
      'bindmd.yaml': '# mine\ntitle: T   # the title\ntoc: true\nmystery: 1\npage:\n  size: A4\n  orientation: landscape\nlint:   # lint\n  rules:\n    MD013: true\n',
    });
    await saveConfig(await loadProject(dir), values((c) => { c.title = 'T'; c.page.orientation = 'landscape'; }));
    expect(readFileSync(join(dir, 'bindmd.yaml'), 'utf8')).toBe('# mine\ntitle: T   # the title\nmystery: 1\npage:\n  orientation: landscape\n');
  });

  it('comments in the language of the document: those of BindMD translated, those written by hand kept', async () => {
    const IT = { title: 'titolo', page: 'pagina', 'page.size': 'formato della carta', lang: 'lingua' };
    const EN = { title: 'title', page: 'page', 'page.size': 'paper size', lang: 'language' };
    const dir = project({
      'README.md': '# Doc\n',
      'bindmd.yaml': '# Impostazioni\ntitle: T                  # titolo\nlang: it                 # lingua\npage:                    # pagina\n  size: A4               # mia nota\n',
    });
    await saveConfig(await loadProject(dir), values((c) => { c.title = 'T'; c.lang = 'en'; c.page.size = 'A5'; }),
      { comments: EN, intro: 'Settings', all: false, translate: { comments: IT, intros: { Impostazioni: 'Settings' } } });
    expect(readFileSync(join(dir, 'bindmd.yaml'), 'utf8'))
      .toBe('# Settings\ntitle: T                 # title\nlang: en                 # language\npage:                    # page\n  size: A5               # mia nota\n');
  });

  it('settings of another project: read only, image paths from the project that takes them', async () => {
    const yaml = 'title: Other\npage:\n  size: A5\nheader:\n  logo: img/logo.svg\n';
    const other = project({ 'README.md': '# O\n', 'img/logo.svg': '<svg/>', 'bindmd.yaml': yaml });
    const here = project({ 'README.md': '<!--bindmd\ntoc: false\n-->\n# H\n' });
    for (const from of [other, join(other, 'bindmd.yaml')]) {
      const c = await settingsFrom(from, here);
      expect([c.title, c.page.size, c.toc]).toEqual(['Other', 'A5', true]);
      expect(c.header.logo).toBe(`${join('..', other.split(/[\\/]/).pop()!, 'img/logo.svg').split('\\').join('/')}`);
    }
    expect(readFileSync(join(other, 'bindmd.yaml'), 'utf8')).toBe(yaml);
    const block = project({ 'README.md': '<!--bindmd\nfooter:\n  pageNumber: right\n-->\n# B\n' });
    expect((await settingsFrom(join(block, 'README.md'), here)).footer.pageNumber).toBe('right');
  });

  it('removes keys and the maps they leave empty', () => {
    expect(removeValues('a: 1\nb:\n  c: 2   # c\n  d: 3\ne: 4\n', [['b', 'c'], ['b', 'd'], ['a']])).toBe('e: 4\n');
    expect(removeValues('m: { x: 1, y: 2 }\n', [['m', 'x']])).toBe('m: { y: 2 }\n');
  });

  it('moves the configuration between bindmd.yaml and the block of the main file, comments included', async () => {
    const dir = project({ 'README.md': '# Doc\n\nText.\n', 'bindmd.yaml': '# YAML intro\ntitle: T   # mine\n' });
    await moveConfig(await loadProject(dir), 'block', { intro: { yaml: 'YAML intro', block: 'Block intro' } });
    expect(existsSync(join(dir, 'bindmd.yaml'))).toBe(false);
    expect(readFileSync(join(dir, 'README.md'), 'utf8')).toBe('<!--bindmd\n# Block intro\ntitle: T   # mine\n-->\n\n# Doc\n\nText.\n');
    expect((await loadProject(dir)).config.title).toBe('T');
    await moveConfig(await loadProject(dir), 'yaml', { intro: { yaml: 'YAML intro', block: 'Block intro' } });
    expect(readFileSync(join(dir, 'README.md'), 'utf8')).toBe('# Doc\n\nText.\n');
    expect(readFileSync(join(dir, 'bindmd.yaml'), 'utf8')).toBe('# YAML intro\ntitle: T   # mine\n');
  });

  it('asks where to create the configuration, then writes bindmd.yaml with comments', async () => {
    const dir = project({ 'README.md': '# Doc\n' });
    const p = await loadProject(dir);
    const v = values((c) => { c.title = 'Nota'; c.page.size = 'A5'; });
    await expect(saveConfig(p, v)).rejects.toBeInstanceOf(ConfigTargetNeeded);
    await saveConfig(p, v, { create: { kind: 'yaml' }, comments: COMMENTS, intro: 'BindMD settings' });
    const text = readFileSync(join(dir, 'bindmd.yaml'), 'utf8');
    expect(text).toBe('# BindMD settings\ntitle: Nota              # title\npage:                    # page\n  size: A5               # paper size\n');
    expect((await loadProject(dir)).config.page.size).toBe('A5');
  });

  it('a block at the top of the main file; then values change in place, hand comments kept', async () => {
    const dir = project({ 'README.md': '# Doc\r\n\r\nText.\r\n' });
    await saveConfig(await loadProject(dir), values((c) => { c.toc = false; }), { create: { kind: 'block', file: 'README.md' }, comments: COMMENTS });
    let text = readFileSync(join(dir, 'README.md'), 'utf8');
    expect(text).toBe('<!--bindmd\r\ntoc: false               # table of contents\r\n-->\r\n\r\n# Doc\r\n\r\nText.\r\n');
    writeFileSync(join(dir, 'README.md'), text.replace('# table of contents', '# mine'));
    await saveConfig(await loadProject(dir), values((c) => { c.toc = true; c.title = 'X'; }), { comments: COMMENTS });
    text = readFileSync(join(dir, 'README.md'), 'utf8');
    // toc back to the default: removed (only the differences are kept)
    expect(text).toBe('<!--bindmd\r\ntitle: X                 # title\r\n-->\r\n\r\n# Doc\r\n\r\nText.\r\n');
  });

  it('keeps image paths relative to the file that holds them, and refuses "-->" in a block', async () => {
    const dir = project({ 'README.md': '# D\n', 'docs/a.md': '<!--bindmd\ntoc: false\n-->\n# A\n', 'bindmd/logo.png': 'x' });
    const p = await loadProject(dir);
    await saveConfig(p, values((c) => { c.toc = false; c.header.logo = 'bindmd/logo.png'; }));
    // the block of docs/a.md: path from its folder
    expect(readFileSync(join(dir, 'docs', 'a.md'), 'utf8')).toBe('<!--bindmd\ntoc: false\nheader:\n  logo: ../bindmd/logo.png\n-->\n# A\n');
    expect((await loadProject(dir)).config.header.logo).toBe('bindmd/logo.png');
    const again = await loadProject(dir);
    await expect(saveConfig(again, values((c) => { c.toc = false; c.subtitle = 'a --> b'; }))).rejects.toThrow('-->');
  });

  it('settings not saved yet: new file list and title for the preview', async () => {
    const dir = project({ 'README.md': '# Doc\n', 'a.md': '# A\n', 'b.md': '# B\n' });
    const p = await loadProject(dir);
    expect(p.files).toEqual(['README.md', 'a.md', 'b.md']);
    const q = await withSettings(p, values((c) => { c.files = ['b.md', 'README.md']; c.title = 'Nuovo'; }));
    expect(q.files).toEqual(['b.md', 'README.md']);
    expect(q.title).toBe('Nuovo');
    expect(readFileSync(join(dir, 'README.md'), 'utf8')).toBe('# Doc\n');
  });
});

describe('saving every setting', () => {
  it('writes the defaults too, reads them back the same, and a second save changes nothing', async () => {
    const dir = project({ 'README.md': '# Doc\n', 'docs/a.md': '# A\n' });
    const v = values((c) => { c.lang = 'it'; c.files = ['docs/a.md', 'README.md']; c.lint.rules = { MD024: false }; });
    await saveConfig(await loadProject(dir), v, { create: { kind: 'yaml' }, all: true });
    const text = readFileSync(join(dir, 'bindmd.yaml'), 'utf8');
    expect(parseDocument(text).errors).toEqual([]);
    const back = await loadProject(dir);
    expect(back.config).toEqual(v);
    expect(back.warnings).toEqual([]);
    expect(await saveConfig(back, v, { all: true })).toEqual([]);
    // back to no rules and the default order: still valid YAML
    await saveConfig(back, values((c) => { c.lang = 'it'; }), { all: true });
    const again = readFileSync(join(dir, 'bindmd.yaml'), 'utf8');
    expect(parseDocument(again).errors).toEqual([]);
    expect((await loadProject(dir)).config).toEqual(values((c) => { c.lang = 'it'; }));
  });
});

describe('writing values in place', () => {
  it('replaces a block map or list without eating the next line', () => {
    const text = 'lint:            # markdownlint\n  rules:          # rules\n    MD024: false\nfiles:\n  - a.md\n  - b.md\ntitle: X\n';
    const out = writeValues(text, { lint: { rules: {} }, files: ['b.md', 'c.md', 'a.md'], title: 'X' });
    expect(parseDocument(out).errors).toEqual([]);
    expect(parseDocument(out).toJS()).toEqual({ lint: { rules: {} }, files: ['b.md', 'c.md', 'a.md'], title: 'X' });
    expect(out).toContain('files:\n  - b.md\n  - c.md\n  - a.md\ntitle: X\n');
  });
  it('writes a list that replaces [] as a block list, keeping the comment of the line', () => {
    const text = 'files: []   # files in order\nexclude: []\n';
    const out = writeValues(text, { files: ['a.md', 'b.md'], exclude: [] });
    expect(parseDocument(out).toJS()).toEqual({ files: ['a.md', 'b.md'], exclude: [] });
    expect(out).toBe('files:   # files in order\n  - a.md\n  - b.md\nexclude: []\n');
  });
});

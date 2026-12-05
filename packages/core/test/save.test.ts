import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ConfigTargetNeeded, saveConfig, valuesToWrite } from '../src/config/save.js';
import { DEFAULTS } from '../src/config/schema.js';
import { loadProject, withSettings } from '../src/project/project.js';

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
  it('writes only what differs from the defaults or is already there', () => {
    const v = values((c) => { c.title = 'T'; });
    expect(valuesToWrite(v, {})).toEqual({ title: 'T' });
    expect(valuesToWrite(values(() => {}), { toc: false })).toEqual({ toc: true });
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
    expect(text).toBe('<!--bindmd\r\ntoc: true               # mine\r\ntitle: X                 # title\r\n-->\r\n\r\n# Doc\r\n\r\nText.\r\n');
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

import { describe, expect, it } from 'vitest';
import { findCommentBlock } from '../src/config/load.js';
import { DEFAULTS, normalizeConfig } from '../src/config/schema.js';

const BOM = String.fromCharCode(0xfeff);

describe('findCommentBlock', () => {
  it('reads the YAML of a block at the top of the file', () => {
    const md = '<!--bindmd\n# comment line\ntitle: Test\ncover: false\n-->\n\n# Heading\n';
    const b = findCommentBlock(md)!;
    expect(b).not.toBeNull();
    expect(b.yaml).toBe('# comment line\ntitle: Test\ncover: false\n');
    expect(md.slice(b.start, b.end).endsWith('-->')).toBe(true);
  });
  it('accepts CRLF, a BOM and leading blank lines', () => {
    const md = BOM + '\r\n<!--bindmd\r\ntitle: X\r\n-->\r\n# H';
    expect(findCommentBlock(md)?.yaml.trim()).toBe('title: X');
  });
  it('ignores a block that is not at the top', () => {
    expect(findCommentBlock('# H\n\n<!--bindmd\ntitle: X\n-->\n')).toBeNull();
  });
  it('ignores other comments', () => {
    expect(findCommentBlock('<!-- markdownlint-disable -->\n# H')).toBeNull();
  });
});

describe('normalizeConfig', () => {
  it('returns the defaults for an empty configuration', () => {
    const { config, warnings } = normalizeConfig({}, 'x');
    expect(config).toEqual(DEFAULTS);
    expect(warnings).toEqual([]);
  });
  it('merges nested values and keeps the other defaults', () => {
    const { config } = normalizeConfig({ page: { margins: { top: '25mm' } }, footer: { pageNumber: 'right' } }, 'x');
    expect(config.page.margins).toEqual({ ...DEFAULTS.page.margins, top: '25mm' });
    expect(config.page.size).toBe('A4');
    expect(config.footer.pageNumber).toBe('right');
  });
  it('warns about unknown keys and invalid values', () => {
    const { config, warnings } = normalizeConfig(
      { titel: 'x', cover: 'yes', page: { size: 'B7' }, footer: { pageNumber: 'top' } }, 'x');
    expect(config.cover).toBe(true);
    expect(config.page.size).toBe('A4');
    expect(config.footer.pageNumber).toBe('center');
    const all = warnings.map((w) => w.message).join('\n');
    for (const word of ['titel', 'cover', 'B7', 'pageNumber']) expect(all).toContain(word);
  });
  it('turns a single string into a list', () => {
    expect(normalizeConfig({ files: 'README.md' }, 'x').config.files).toEqual(['README.md']);
  });
  it('disables exclusion markers that contain each other', () => {
    const { config } = normalizeConfig({ excludeZone: { start: 'NO', stop: 'NO_END' } }, 'x');
    expect(config.excludeZone).toEqual({ start: '', stop: '' });
  });
  it('keeps free maps as they are', () => {
    expect(normalizeConfig({ lint: { rules: { MD013: false } } }, 'x').config.lint.rules).toEqual({ MD013: false });
  });
});

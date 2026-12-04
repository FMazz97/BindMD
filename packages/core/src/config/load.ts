// Locating and reading the configuration: bindmd.yaml in the project root, or a <!--bindmd ... --> block at the
// top of the README (whole project) or of the single opened file.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename, join, relative, sep } from 'node:path';
import { parse as parseYaml } from 'yaml';
import type { ConfigSource, Warning } from '../types.js';

export const CONFIG_FILE = 'bindmd.yaml';
export const COMMENT_TAG = 'bindmd';

/** Matches the configuration block: "<!--bindmd" alone on the first non-blank line, closed by a "-->" line. */
const BLOCK_RE = /^\uFEFF?(?:[ \t]*\r?\n)*<!--bindmd[ \t]*\r?\n([\s\S]*?)^[ \t]*-->[ \t]*$/m;

export interface CommentBlock {
  /** YAML text inside the block */
  yaml: string;
  /** Offsets of the whole block (from "<!--" to the end of "-->") in the Markdown text */
  start: number;
  end: number;
}

export function findCommentBlock(markdown: string): CommentBlock | null {
  const m = BLOCK_RE.exec(markdown);
  if (!m || m.index !== 0) return null;
  const start = markdown.indexOf('<!--bindmd');
  return { yaml: m[1], start, end: m[0].length };
}

/** True when the text has a "<!--bindmd" line anywhere, even where it is not read as configuration. */
export function mentionsCommentBlock(markdown: string): boolean {
  return /^[ \t]*<!--bindmd\b/m.test(markdown);
}

export interface LoadedConfig {
  data: unknown;
  source: ConfigSource;
  warnings: Warning[];
}

function parse(text: string, where: string, warnings: Warning[]): unknown {
  if (text.includes('-->')) {
    warnings.push({
      source: 'config', severity: 'error', file: where,
      message: 'the <!--bindmd block contains "-->", which closes the HTML comment early: remove it from the values',
    });
  }
  try {
    return parseYaml(text) ?? {};
  } catch (e) {
    warnings.push({ source: 'config', severity: 'error', file: where, message: `invalid YAML: ${(e as Error).message}` });
    return {};
  }
}

async function readBlock(file: string): Promise<CommentBlock | null> {
  if (!existsSync(file)) return null;
  return findCommentBlock(await readFile(file, 'utf8'));
}

export interface LoadConfigOptions {
  /** Single-file mode: the configuration can only come from this file's block */
  singleFile?: string;
  /**
   * Project mode: file whose block holds the project configuration when bindmd.yaml is missing.
   * Default README.md; the app passes the file that opened the folder as a project.
   */
  blockFile?: string;
  /** Configuration file outside the project (command line): wins over everything */
  external?: string;
}

/** Finds the configuration of a project rooted at `root`. */
export async function loadConfig(root: string, opts: LoadConfigOptions = {}): Promise<LoadedConfig> {
  const warnings: Warning[] = [];
  if (opts.external) {
    const data = parse(await readFile(opts.external, 'utf8'), opts.external, warnings);
    return { data, source: { kind: 'external', path: opts.external }, warnings };
  }

  if (opts.singleFile) {
    const block = await readBlock(opts.singleFile);
    if (block) return { data: parse(block.yaml, basename(opts.singleFile), warnings), source: { kind: 'comment', path: opts.singleFile }, warnings };
    return { data: {}, source: { kind: 'none' }, warnings };
  }

  const yamlPath = join(root, CONFIG_FILE);
  const blockPath = opts.blockFile ?? join(root, 'README.md');
  const blockName = relative(root, blockPath).split(sep).join('/');
  const block = await readBlock(blockPath);
  if (existsSync(yamlPath)) {
    if (block) {
      warnings.push({
        source: 'config', severity: 'warning', file: blockName,
        message: `${CONFIG_FILE} exists: the <!--bindmd block in ${blockName} is ignored`,
      });
    }
    return { data: parse(await readFile(yamlPath, 'utf8'), CONFIG_FILE, warnings), source: { kind: 'yaml', path: yamlPath }, warnings };
  }
  if (block) return { data: parse(block.yaml, blockName, warnings), source: { kind: 'comment', path: blockPath }, warnings };
  return { data: {}, source: { kind: 'none' }, warnings };
}

/**
 * True when a Markdown file should open its folder as a project: bindmd.yaml next to it, or the file is
 * README.md / index.md with a <!--bindmd block. In any other file the block holds the settings of that file alone.
 */
export async function opensAsProject(file: string, folder: string): Promise<boolean> {
  if (existsSync(join(folder, CONFIG_FILE))) return true;
  if (!/^(readme|index)\.md$/i.test(basename(file))) return false;
  return (await readBlock(file)) !== null;
}

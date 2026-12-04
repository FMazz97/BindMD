// Project loading: root, configuration, files to include, title and version.
import { existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { findCommentBlock, loadConfig, mentionsCommentBlock } from '../config/load.js';
import { normalizeConfig } from '../config/schema.js';
import type { Project, Warning } from '../types.js';
import { expandFiles, scanMarkdown } from './scan.js';
import { latestGitTag } from './version.js';

export interface LoadProjectOptions {
  /** Configuration file outside the project, wins over everything (command line, tests) */
  externalConfig?: string;
  /** Project mode: file whose <!--bindmd block holds the configuration when bindmd.yaml is missing */
  blockFile?: string;
  /** Open a Markdown file's folder as a project instead of the file alone */
  asProject?: boolean;
}

/** Removes HTML comments and fenced code blocks, which may contain lines that look like headings. */
function stripNonText(md: string): string {
  return md
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^([ \t]*)(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1\2[ \t]*$/gm, '');
}

/** First level-1 ATX heading of a Markdown text ("# Title"), or ''. */
export function firstHeading(md: string): string {
  const m = /^#[ \t]+(.+?)[ \t]*#*[ \t]*$/m.exec(stripNonText(md));
  return m ? m[1].trim() : '';
}

/**
 * <!--bindmd blocks that are not read, so that they do not fail silently: a block that is not at the top of its
 * file, or a block in a file of a project other than the one that holds the project configuration.
 */
async function unusedBlocks(root: string, files: string[], configPath: string, blockFile: string, singleFile: boolean): Promise<Warning[]> {
  const out: Warning[] = [];
  for (const f of files) {
    const abs = join(root, f);
    if (abs === configPath) continue;
    let text: string;
    try { text = await readFile(abs, 'utf8'); } catch { continue; }
    if (!mentionsCommentBlock(text)) continue;
    const atTop = findCommentBlock(text) !== null;
    if (!atTop) {
      out.push({ source: 'config', severity: 'warning', file: f, message: 'the <!--bindmd block is ignored: it must be at the very top of the file' });
    } else if (!singleFile && abs !== blockFile) {
      out.push({
        source: 'config', severity: 'warning', file: f,
        message: 'the <!--bindmd block is ignored: in a project the settings come from bindmd.yaml or README.md; open this file on its own to use its block',
      });
    }
  }
  return out;
}

/**
 * Loads a project from a folder or a Markdown file.
 * A file is a single-file project unless `asProject` is set, in which case its folder is the root.
 */
export async function loadProject(target: string, opts: LoadProjectOptions = {}): Promise<Project> {
  const abs = resolve(target);
  if (!existsSync(abs)) throw new Error(`Not found: ${abs}`);
  const isFile = statSync(abs).isFile();
  const singleFile = isFile && !opts.asProject;
  const root = isFile ? dirname(abs) : abs;
  const blockFile = opts.blockFile ?? (isFile && opts.asProject ? abs : undefined);

  const loaded = await loadConfig(root, {
    external: opts.externalConfig,
    singleFile: singleFile ? abs : undefined,
    blockFile,
  });
  const where = loaded.source.kind === 'none' ? '' : basename(loaded.source.path);
  const { config, warnings } = normalizeConfig(loaded.data, where);
  warnings.unshift(...loaded.warnings);

  let files: string[];
  if (singleFile) files = [basename(abs)];
  else if (config.files.length) files = await expandFiles(root, config.files, config.exclude, warnings);
  else files = await scanMarkdown(root, config.exclude);
  if (!files.length) warnings.push({ source: 'project', severity: 'error', message: 'no Markdown files to export' });
  warnings.push(...await unusedBlocks(root, files, loaded.source.kind === 'none' ? '' : loaded.source.path, blockFile ?? join(root, 'README.md'), singleFile));

  // Title: configuration, else first "# ..." of README.md (single file: of the file), else the folder name
  let title = config.title.trim();
  if (!title) {
    const readme = join(root, 'README.md');
    const titleFile = singleFile ? abs : !existsSync(readme) && blockFile ? blockFile : readme;
    if (existsSync(titleFile)) title = firstHeading(await readFile(titleFile, 'utf8'));
  }
  if (!title) title = singleFile ? basename(abs).replace(/\.md$/i, '') : basename(root.replace(/[\\/]+$/, '')) || root;

  let version = config.version.trim();
  if (!version && config.versionFromGit) version = await latestGitTag(root);

  return {
    root: root.endsWith(sep) && root.length > 3 ? root.slice(0, -1) : root,
    singleFile,
    config,
    configSource: loaded.source,
    files,
    title,
    version,
    warnings,
  };
}

/** Default PDF file name: "<Title>_<Version>.pdf", whitespace and characters invalid in file names become "_". */
export function defaultPdfName(project: Project): string {
  if (project.config.output.trim()) return basename(project.config.output.trim());
  let name = project.title + (project.version ? `_${project.version}` : '');
  // eslint-disable-next-line no-control-regex
  name = name.replace(/[\x00-\x1f\\/:*?"<>|\s]+/g, '_').replace(/^[_.]+|[_.]+$/g, '');
  return `${name || 'document'}.pdf`;
}

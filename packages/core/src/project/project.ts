// Project loading: root, configuration, files to include, title and version.
import { existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename, dirname, relative, resolve, sep } from 'node:path';
import { fileLayers, layersMisaligned, loadConfigLayers, mainFiles, mergeLayers, misplacedBlocks, sameValues, sourceOf } from '../config/load.js';
import { normalizeConfig, type Config } from '../config/schema.js';
import type { Project, Warning } from '../types.js';
import { expandFiles, scanMarkdown } from './scan.js';
import { latestGitTag } from './version.js';

export interface LoadProjectOptions {
  /** Configuration file outside the project, replaces every other source (command line, tests) */
  externalConfig?: string;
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

async function listFiles(root: string, config: Config, warnings: Warning[]): Promise<string[]> {
  if (config.files.length) return expandFiles(root, config.files, config.exclude, warnings);
  return scanMarkdown(root, config.exclude);
}

/**
 * Loads a project from a folder or a Markdown file.
 * A file is a single-file project unless `asProject` is set, in which case its folder is the root.
 * Configuration: see config/load.ts (bindmd.yaml, main file block, blocks of the files, merged key by key).
 */
export async function loadProject(target: string, opts: LoadProjectOptions = {}): Promise<Project> {
  const abs = resolve(target);
  if (!existsSync(abs)) throw new Error(`Not found: ${abs}`);
  const isFile = statSync(abs).isFile();
  const singleFile = isFile && !opts.asProject;
  const root = isFile ? dirname(abs) : abs;

  const loaded = await loadConfigLayers(root, { external: opts.externalConfig, singleFile: singleFile ? abs : undefined });
  const warnings: Warning[] = [...loaded.warnings];
  let layers = loaded.layers;
  const where = () => (layers[0] ? relative(root, layers[0].path).split(sep).join('/') : '');
  let merged = mergeLayers(layers);
  let { config, warnings: configWarnings } = normalizeConfig(merged, where());

  let files: string[];
  if (singleFile) files = [basename(abs)];
  else {
    const listWarnings: Warning[] = [];
    files = await listFiles(root, config, listWarnings);
    if (!opts.externalConfig) {
      // blocks of the files, below bindmd.yaml and the main file; they may change the list itself
      const extra = await fileLayers(root, files, new Set(layers.map((l) => l.path)), warnings);
      if (extra.length) {
        const before = config;
        layers = [...layers, ...extra];
        merged = mergeLayers(layers);
        ({ config, warnings: configWarnings } = normalizeConfig(merged, where()));
        if (!sameValues([before.files, before.exclude], [config.files, config.exclude])) {
          listWarnings.length = 0;
          files = await listFiles(root, config, listWarnings);
        }
      }
    }
    warnings.push(...listWarnings);
  }
  warnings.push(...configWarnings);
  if (!files.length) warnings.push({ source: 'project', severity: 'error', code: 'noFiles', message: 'no Markdown files to export' });
  warnings.push(...await misplacedBlocks(root, files));

  const configMisaligned = layersMisaligned(layers, merged);
  if (configMisaligned) {
    const names = layers.map((l) => relative(root, l.path).split(sep).join('/')).join(', ');
    warnings.push({
      source: 'config', severity: 'warning', code: 'configMisaligned', args: [names],
      message: `the settings differ between ${names}: each one is taken from the highest source that has it (bindmd.yaml, then README/index, then the files in print order)`,
    });
  }

  // Title: configuration, else first "# ..." of the main file (single file: of the file), else the folder name
  let title = config.title.trim();
  if (!title) {
    const titleFile = singleFile ? abs : mainFiles(root)[0] ?? (isFile ? abs : undefined);
    if (titleFile && existsSync(titleFile)) title = firstHeading(await readFile(titleFile, 'utf8'));
  }
  if (!title) title = singleFile ? basename(abs).replace(/\.(md|txt)$/i, '') : basename(root.replace(/[\\/]+$/, '')) || root;

  let version = config.version.trim();
  if (!version && config.versionFromGit) version = await latestGitTag(root);

  return {
    root: root.endsWith(sep) && root.length > 3 ? root.slice(0, -1) : root,
    singleFile,
    config,
    configSource: sourceOf(layers),
    configLayers: layers,
    configMisaligned,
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

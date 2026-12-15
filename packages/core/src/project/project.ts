// Project loading: root, configuration, files to include, title and version.
import { existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename, dirname, relative, resolve, sep } from 'node:path';
import { fileLayers, layersMisaligned, loadConfigLayers, mainFiles, mergeLayers, misplacedBlocks, rebasePaths, sameValues, sourceOf } from '../config/load.js';
import { normalizeConfig, type Config } from '../config/schema.js';
import type { Project, Warning } from '../types.js';
import { expandFiles, scanMarkdown } from './scan.js';
import { dayText, latestGitTag, latestTagAuthors, latestTagDate, latestTagInfo } from './version.js';

export interface LoadProjectOptions {
  /** Configuration file outside the project, replaces every other source (command line, tests) */
  externalConfig?: string;
  /** Open a Markdown file's folder as a project instead of the file alone */
  asProject?: boolean;
  /** Language of the document when the configuration has none (default: en) */
  lang?: string;
}

/**
 * The print settings of another project, to use in the one at `toRoot` ("Use the settings of another project"):
 * `from` is a project folder, its bindmd.yaml, a Markdown file with a <!--bindmd block (its project when it is the main
 * file, else the file alone) or any YAML file (like --config). Image paths become relative to `toRoot`. Nothing is
 * written: the caller shows them, and saving them is a choice of the user.
 */
export async function settingsFrom(from: string, toRoot: string): Promise<Config> {
  const abs = resolve(from);
  if (!existsSync(abs)) throw new Error(`Not found: ${abs}`);
  const name = basename(abs);
  let p: Project;
  if (statSync(abs).isDirectory()) p = await loadProject(abs, { asProject: true });
  else if (/^bindmd\.ya?ml$/i.test(name)) p = await loadProject(dirname(abs), { asProject: true });
  else if (/\.(md|txt)$/i.test(name)) {
    const main = mainFiles(dirname(abs)).some((f) => resolve(f) === abs);
    p = main ? await loadProject(dirname(abs), { asProject: true }) : await loadProject(abs);
  } else p = await loadProject(dirname(abs), { asProject: true, externalConfig: abs });
  return rebasePaths(p.config as unknown as Record<string, unknown>, p.root, toRoot) as unknown as Config;
}

/** Removes HTML comments and fenced code blocks, which may contain lines that look like headings. */
function stripNonText(md: string): string {
  return md
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^([ \t]*)(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1\2[ \t]*$/gm, '');
}

/** First level-1 ATX heading of a Markdown text ("# Title"), or ''. */
export function firstHeading(md: string): string {
  const m = /^#[ \t]+(.+?)[ \t]*#*[ \t]*$/m.exec(stripNonText(md.replace(/^﻿/, '')));
  return m ? m[1].trim() : '';
}

/**
 * Title: configuration, else first "# ..." of the main file (single file: of the file; a file opened as a project
 * without main file: of that file), else the folder name. Version: configuration, else the latest Git tag (if
 * versionFromGit). Author: configuration, else who made the latest Git tag, or every author up to it (authorFromGit,
 * authorFromGitAll).
 */
/** Where an automatic title comes from: the first heading of a file (path from the root), the file name, the folder name */
export type TitleSource = { kind: 'heading'; file: string } | { kind: 'file' } | { kind: 'folder' };

async function titleAndVersion(config: Config, root: string, singleFile: boolean, file?: string): Promise<{ title: string; version: string; author: string; titleSource: TitleSource }> {
  let title = config.title.trim();
  let titleSource: TitleSource = { kind: 'folder' };
  if (!title) {
    const titleFile = singleFile ? file : mainFiles(root)[0] ?? file;
    if (titleFile && existsSync(titleFile)) {
      title = firstHeading(await readFile(titleFile, 'utf8'));
      if (title) titleSource = { kind: 'heading', file: relative(root, titleFile).split(sep).join('/') };
    }
  }
  if (!title) {
    titleSource = { kind: singleFile && file ? 'file' : 'folder' };
    title = singleFile && file ? basename(file).replace(/\.(md|txt)$/i, '') : basename(root.replace(/[\\/]+$/, '')) || root;
  }
  let version = config.version.trim();
  if (!version && config.versionFromGit) version = await latestGitTag(root);
  let author = config.author.trim();
  if (!author && config.authorFromGit) author = await latestTagAuthors(root, config.authorFromGitAll);
  return { title, version, author, titleSource };
}

/** Date of the document: the one written, else (dateAuto) the day of the latest Git tag (dateFromTag) or today */
async function documentDate(config: Config, root: string): Promise<string> {
  const written = config.date.trim();
  if (written || !config.dateAuto) return written;
  return (config.dateFromTag && await latestTagDate(root)) || dayText(new Date());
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

  const { title, version, author } = await titleAndVersion(config, root, singleFile, isFile ? abs : undefined);
  const date = await documentDate(config, root);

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
    author,
    date,
    lang: config.lang.trim() || opts.lang || 'en',
    defaultLang: opts.lang || 'en',
    warnings,
  };
}

/**
 * A name that every file system accepts: characters invalid on Windows (and so on the others) become "_", runs of
 * spaces one space (or "_" with `underscore`), no dots or spaces at the ends, no reserved Windows names (CON, NUL, …).
 * Same rule in the print panel (app/src/renderer/src/PrintPanel.tsx).
 */
export function safeFileName(name: string, underscore = false): string {
  // eslint-disable-next-line no-control-regex
  let s = name.replace(/\s*[\x00-\x1f\\/:*?"<>|]+\s*/g, '_').replace(/\s+/g, underscore ? '_' : ' ');
  if (underscore) s = s.replace(/_{2,}/g, '_');
  s = s.replace(/^[\s.]+|[\s.]+$/g, '');
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(s)) s = `_${s}`;
  return s;
}

/** PDF file name: `output` of the configuration, else "<Title>_<Version>.pdf", made safe for every file system. */
export function defaultPdfName(project: Project): string {
  const custom = basename(project.config.output.trim().replace(/\\/g, '/')).replace(/\.pdf$/i, '');
  const name = custom || project.title + (project.version ? `_${project.version}` : '');
  return `${safeFileName(name, project.config.outputUnderscore) || 'document'}.pdf`;
}

/** Folder of the PDF: `outputDir` of the configuration (relative to the root, or absolute), else the root. */
export function pdfFolder(project: Project): string {
  return resolve(project.root, project.config.outputDir.trim() || '.');
}

/**
 * The project with print settings that are not saved yet (print panel: preview and PDF of what it shows). `values` is
 * the whole configuration as the panel holds it, image paths relative to the root. The sources are not touched.
 */
export async function withSettings(project: Project, values: Record<string, unknown>): Promise<Project> {
  const warnings: Warning[] = [];
  const where = project.configLayers[0] ? relative(project.root, project.configLayers[0].path).split(sep).join('/') : '';
  const { config, warnings: configWarnings } = normalizeConfig(values, where);
  let files = project.files;
  if (!project.singleFile && !sameValues([project.config.files, project.config.exclude], [config.files, config.exclude])) {
    files = await listFiles(project.root, config, warnings);
    if (!files.length) warnings.push({ source: 'project', severity: 'error', code: 'noFiles', message: 'no Markdown files to export' });
  }
  // title and version change only when their settings do
  const old = project.config;
  const same = old.title.trim() === config.title.trim() && old.version.trim() === config.version.trim() && old.versionFromGit === config.versionFromGit
    && old.author.trim() === config.author.trim() && old.authorFromGit === config.authorFromGit && old.authorFromGitAll === config.authorFromGitAll;
  const { title, version, author } = same ? project
    : await titleAndVersion(config, project.root, project.singleFile, project.singleFile ? resolve(project.root, project.files[0]) : undefined);
  // the warnings about the values are those of the new values; the others (reading the sources, files) stay
  const oldValueWarnings = new Set(normalizeConfig(mergeLayers(project.configLayers), where).warnings.map((w) => w.message));
  const kept = project.warnings.filter((w) => !(w.source === 'config' && oldValueWarnings.has(w.message)));
  const lang = config.lang.trim() || project.defaultLang;
  const date = await documentDate(config, project.root);
  return { ...project, config, files, title, version, author, date, lang, warnings: [...kept, ...configWarnings, ...warnings] };
}

/**
 * Title, version and author the project gets when the configuration leaves them empty (placeholders of the print
 * panel): author = who made the latest tag, authors = every author up to it.
 */
export async function automaticTitleAndVersion(project: Project): Promise<{
  title: string; version: string; author: string; authors: string; titleSource: TitleSource; tag: { tag: string; tagger: boolean } | null;
  /** Today, and the day of the latest Git tag ('' without tags) */
  today: string; tagDate: string;
}> {
  const auto = await titleAndVersion({ ...project.config, title: '', version: '', versionFromGit: true, author: '', authorFromGit: true, authorFromGitAll: false },
    project.root, project.singleFile, project.singleFile ? resolve(project.root, project.files[0]) : undefined);
  return {
    ...auto, authors: await latestTagAuthors(project.root, true), tag: await latestTagInfo(project.root),
    today: dayText(new Date()), tagDate: await latestTagDate(project.root),
  };
}

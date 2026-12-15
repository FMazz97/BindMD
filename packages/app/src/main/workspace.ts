// The open workspace: a project folder or a single Markdown file.
import { existsSync, statSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import {
  automaticTitleAndVersion, checkProject, computeGeometry, DEFAULTS, findLetterheadImage, FOOTER_CLASHES, isDocument, lintConfig, loadProject,
  mainFiles, naturalCompare, opensAsProject, readMarkdownlintFile, ruleOn, ALL_RULES, scanMarkdown, knownMarkers, writeMarkers,
  type MarkerStyle, type Project, type Warning,
} from '@bindmd/core';
import { getSettings } from './settings.js';
import { uiLanguage } from './language.js';
import type { PrintInfo, PrintSettings, TreeNode, WorkspaceInfo } from '../shared/types.js';

// what the tree opens: Markdown and text, the images a document can use, YAML (bindmd.yaml, .markdownlint.yaml);
// every other file and the folders without any of them are shown dimmed ('other', muted)
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp']);
const YAML_EXT = new Set(['.yaml', '.yml']);
/** Beyond this many entries the tree stops growing (someone opened a whole disk) */
const MAX_TREE_ENTRIES = 5000;

interface Current {
  id: number;
  target: string;
  asProject: boolean;
  project: Project;
}

// several workspaces can be open at the same time (projects and single files), each with its number
const opened = new Map<number, Current>();
let nextId = 1;

/** Error with a code the interface translates */
export class WorkspaceError extends Error {
  constructor(readonly code: 'notFound' | 'notMarkdown' | 'notOpen', path: string) {
    super(`${code}: ${path}`);
  }
}

/** Project of an open workspace; throws when it is not open (any more) */
export function projectOf(id: number): Project {
  const c = opened.get(id);
  if (!c) throw new WorkspaceError('notOpen', String(id));
  return c.project;
}
export const isOpen = (id: number) => opened.has(id);
export const openIds = () => [...opened.keys()];

async function scanTree(root: string, included: Set<string>): Promise<{ tree: TreeNode[]; truncated: boolean }> {
  let count = 0;
  let truncated = false;
  const walk = async (dir: string, rel: string): Promise<TreeNode[]> => {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return [];
    }
    entries.sort((a, b) => naturalCompare(a.name, b.name));
    const dirs: TreeNode[] = [];
    const files: TreeNode[] = [];
    for (const e of entries) {
      if (count >= MAX_TREE_ENTRIES) { truncated = true; break; }
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      const path = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) {
        count++;
        const children = await walk(join(dir, e.name), path);
        const useful = children.some((c) => c.kind === 'dir' ? !c.muted : c.kind !== 'other');
        dirs.push({ name: e.name, path, kind: 'dir', children, ...(useful ? {} : { muted: true }) });
      } else if (e.isFile()) {
        if (isDocument(e.name)) files.push({ name: e.name, path, kind: 'md', included: included.has(path) });
        else if (IMAGE_EXT.has(extname(e.name).toLowerCase())) files.push({ name: e.name, path, kind: 'image' });
        else if (YAML_EXT.has(extname(e.name).toLowerCase())) files.push({ name: e.name, path, kind: 'yaml' });
        else files.push({ name: e.name, path, kind: 'other' });
        count++;
      }
    }
    return [...dirs, ...files];
  };
  const tree = await walk(root, '');
  return { tree, truncated };
}

async function describe(c: Current): Promise<WorkspaceInfo> {
  const p = c.project;
  const included = new Set(p.files);
  const { tree, truncated } = p.singleFile
    ? { tree: [{ name: p.files[0], path: p.files[0], kind: 'md' as const, included: true }], truncated: false }
    : await scanTree(p.root, included);
  const cfg = p.configSource;
  // overlaps in the footer: errors in the warnings panel (the export refuses to start until they are fixed)
  const geometryWarnings: Warning[] = [];
  const geometry = await computeGeometry(p.config, p.root, geometryWarnings);
  const blocking = geometryWarnings.filter((w) => w.code && FOOTER_CLASHES.has(w.code))
    .map((w) => ({ ...w, file: p.configLayers[0] ? relative(p.root, p.configLayers[0].path).split(sep).join('/') : undefined }));
  // warnings of the files (markdownlint, links), read from the disk: the editor checks the open file as it changes
  const fileWarnings = await checkProject(p, { markdownlint: getSettings().lint, links: getSettings().linkCheck, appRules: getSettings().lintRules });
  return {
    id: c.id,
    target: c.target,
    root: p.root,
    singleFile: p.singleFile,
    title: p.title,
    version: p.version,
    files: p.files,
    config: cfg.kind === 'none' ? { kind: 'none' } : { kind: cfg.kind, path: cfg.path },
    configSources: p.configLayers.map((l) => relative(p.root, l.path).split(sep).join('/')),
    configMisaligned: p.configMisaligned,
    warnings: [...p.warnings, ...blocking, ...fileWarnings].map((w) => ({ ...w })),
    tree,
    treeTruncated: truncated,
    pageWidthPx: Math.round((geometry.contentWidthMm * 96) / 25.4),
    excludeZone: { ...p.config.excludeZone },
    lintMarkers: lintMarkersOf(p),
    print: await printInfo(p),
  };
}

/** What the print panel shows: the settings in use, the defaults, the documents of the project, the placeholders. */
async function printInfo(p: Project): Promise<PrintInfo> {
  const auto = await automaticTitleAndVersion(p);
  let documents = p.singleFile ? [...p.files] : await scanMarkdown(p.root, []);
  // files listed by hand that the default list does not have (.txt, ...) stay visible
  documents = [...documents, ...p.files.filter((f) => !documents.includes(f))];
  const main = p.singleFile ? null : mainFiles(p.root)[0];
  const fileRules = readMarkdownlintFile(p.root);
  return {
    values: structuredClone(p.config) as PrintSettings,
    defaults: structuredClone(DEFAULTS) as PrintSettings,
    documents,
    autoTitle: auto.title,
    autoVersion: auto.version,
    autoAuthor: auto.author,
    autoAuthors: auto.authors,
    autoTitleSource: auto.titleSource,
    autoTag: auto.tag,
    autoToday: auto.today,
    autoTagDate: auto.tagDate,
    moveTo: moveTarget(p, main ?? undefined),
    blockFile: p.singleFile ? p.files[0] : main ? relative(p.root, main).split(sep).join('/') : p.files[0] ?? null,
    external: p.configLayers.some((l) => l.level === 'external'),
    autoLogo: !!findLetterheadImage(p.root, '', 'header', []),
    autoFooterImage: !!findLetterheadImage(p.root, '', 'footer', []),
    defaultLang: p.defaultLang,
    lintEnabled: getSettings().lint,
    lintInherited: inheritedRules(fileRules),
    lintFile: fileRules ? lintFileName(p.root) : null,
    appMarkerStyle: getSettings().lintMarkerStyle,
  };
}

/** Where "Move to …" sends the configuration: the block of the main file (else of the first file) or bindmd.yaml */
function moveTarget(p: Project, main: string | undefined): PrintInfo['moveTo'] {
  if (p.singleFile || p.configLayers.some((l) => l.level === 'external')) return null;
  const levels = p.configLayers.map((l) => l.level);
  if (levels.includes('yaml')) {
    const file = main ? relative(p.root, main).split(sep).join('/') : p.files[0];
    return file ? { kind: 'block', file } : null;
  }
  return levels.includes('main') ? { kind: 'yaml' } : null;
}

/** Markers that "Turn off" writes (lint.markers of the project, else the app setting) and those recognized */
function lintMarkersOf(p: Project): WorkspaceInfo['lintMarkers'] {
  const custom = { start: p.config.lint.start, stop: p.config.lint.stop };
  const style = (p.config.lint.markers || getSettings().lintMarkerStyle) as MarkerStyle;
  return { ...writeMarkers(style, custom), known: knownMarkers(custom) };
}

/** On / off of every markdownlint rule before lint.rules of the project: its .markdownlint file, the app settings, the defaults */
function inheritedRules(fileRules: Record<string, unknown> | undefined): Record<string, boolean> {
  const c = lintConfig({ fileRules, appRules: getSettings().lintRules });
  return Object.fromEntries(ALL_RULES.map((r) => [r, ruleOn(c, r)]));
}

function lintFileName(root: string): string | null {
  return ['.markdownlint.json', '.markdownlint.jsonc', '.markdownlint.yaml', '.markdownlint.yml'].find((n) => existsSync(join(root, n))) ?? null;
}

/**
 * Opens a folder or a Markdown file. A file opens its folder as a project when asked to, or when
 * the folder has bindmd.yaml or the file has its own <!--bindmd block.
 */
export async function openWorkspace(path: string, asProject?: boolean): Promise<WorkspaceInfo> {
  const target = resolve(path);
  if (!existsSync(target)) throw new WorkspaceError('notFound', target);
  const isFile = statSync(target).isFile();
  if (isFile && !isDocument(target)) throw new WorkspaceError('notMarkdown', target);
  const project = isFile && asProject === undefined
    ? await loadProject(target, { asProject: await opensAsProject(target, dirname(target)), lang: uiLanguage() })
    : await loadProject(target, { asProject: isFile && !!asProject, lang: uiLanguage() });
  const asProj = isFile && !project.singleFile;
  // the same folder or file opened in the same way again: the workspace already open, read again
  const same = [...opened.values()].find((c) => c.target === target && c.asProject === asProj);
  const c: Current = { id: same?.id ?? nextId++, target, asProject: asProj, project };
  opened.set(c.id, c);
  return describe(c);
}

/** Reads a workspace again from disk (configuration, files, tree), keeping the way it was opened. */
export async function reloadWorkspace(id: number): Promise<WorkspaceInfo> {
  const c = opened.get(id);
  if (!c) throw new WorkspaceError('notOpen', String(id));
  if (!existsSync(c.target)) throw new WorkspaceError('notFound', c.target);
  const next = { ...c, project: await loadProject(c.target, { asProject: c.asProject, lang: uiLanguage() }) };
  opened.set(id, next);
  return describe(next);
}

export function closeWorkspace(id: number) {
  opened.delete(id);
}

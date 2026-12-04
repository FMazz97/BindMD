// The open workspace: a project folder or a single Markdown file.
import { existsSync, statSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';
import { computeGeometry, isMarkdown, loadProject, naturalCompare, opensAsProject, type Project } from '@bindmd/core';
import type { TreeNode, WorkspaceInfo } from '../shared/types.js';

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.bmp']);
/** Beyond this many entries the tree stops growing (someone opened a whole disk) */
const MAX_TREE_ENTRIES = 5000;

interface Current {
  target: string;
  asProject: boolean;
  project: Project;
}

let current: Current | null = null;

/** Error with a code the interface translates */
export class WorkspaceError extends Error {
  constructor(readonly code: 'notFound' | 'notMarkdown', path: string) {
    super(`${code}: ${path}`);
  }
}

export const currentProject = () => current?.project ?? null;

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
        const children = await walk(join(dir, e.name), path);
        if (children.length) dirs.push({ name: e.name, path, kind: 'dir', children });
      } else if (e.isFile()) {
        if (isMarkdown(e.name)) files.push({ name: e.name, path, kind: 'md', included: included.has(path) });
        else if (IMAGE_EXT.has(extname(e.name).toLowerCase())) files.push({ name: e.name, path, kind: 'image' });
        else continue;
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
  const configDir = cfg.kind === 'none' ? p.root : dirname(cfg.path);
  const geometry = await computeGeometry(p.config, p.root, [], configDir);
  return {
    target: c.target,
    root: p.root,
    singleFile: p.singleFile,
    blockFile: cfg.kind === 'comment' && statSync(c.target).isFile() && !p.singleFile ? c.target : undefined,
    title: p.title,
    version: p.version,
    files: p.files,
    config: cfg.kind === 'none' ? { kind: 'none' } : { kind: cfg.kind, path: cfg.path },
    warnings: p.warnings.map((w) => ({ ...w })),
    tree,
    treeTruncated: truncated,
    pageWidthPx: Math.round((geometry.contentWidthMm * 96) / 25.4),
    excludeZone: { ...p.config.excludeZone },
  };
}

/**
 * Opens a folder or a Markdown file. A file opens its folder as a project when asked to, or when
 * the folder has bindmd.yaml or the file has its own <!--bindmd block.
 */
export async function openWorkspace(path: string, asProject?: boolean): Promise<WorkspaceInfo> {
  const target = resolve(path);
  if (!existsSync(target)) throw new WorkspaceError('notFound', target);
  const isFile = statSync(target).isFile();
  if (isFile && !isMarkdown(target)) throw new WorkspaceError('notMarkdown', target);
  const project = isFile && asProject === undefined
    ? await loadProject(target, { asProject: await opensAsProject(target, dirname(target)) })
    : await loadProject(target, { asProject: isFile && !!asProject });
  current = { target, asProject: isFile && !project.singleFile, project };
  return describe(current);
}

/** Reads the workspace again from disk (configuration, files, tree), keeping the way it was opened. */
export async function reloadWorkspace(): Promise<WorkspaceInfo | null> {
  if (!current) return null;
  if (!existsSync(current.target)) throw new WorkspaceError('notFound', current.target);
  current = { ...current, project: await loadProject(current.target, { asProject: current.asProject }) };
  return describe(current);
}

export function closeWorkspace() {
  current = null;
}

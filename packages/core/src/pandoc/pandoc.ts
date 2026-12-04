// Runs Pandoc with the export filter: one HTML fragment per Markdown file.
import { spawn } from 'node:child_process';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Project, Resources, Warning } from '../types.js';

export interface RunResult { stdout: string; stderr: string; code: number }

export function runProcess(exe: string, args: string[], opts: { cwd?: string; env?: NodeJS.ProcessEnv; input?: string } = {}): Promise<RunResult> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(exe, args, { cwd: opts.cwd, env: opts.env, windowsHide: true });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout.on('data', (d: Buffer) => out.push(d));
    child.stderr.on('data', (d: Buffer) => err.push(d));
    child.on('error', reject);
    child.on('close', (code) => resolvePromise({
      stdout: Buffer.concat(out).toString('utf8'),
      stderr: Buffer.concat(err).toString('utf8'),
      code: code ?? -1,
    }));
    if (opts.input !== undefined) child.stdin.end(opts.input, 'utf8');
    else child.stdin.end();
  });
}

/** Must match id_of() in export.lua */
export function fileId(rel: string): string {
  return rel.replace(/\.(md|txt)$/i, '').replace(/[/ ]/g, '-').toLowerCase();
}

const readerCache = new Map<string, string>();

/** "gfm-alerts" when this Pandoc converts GitHub alerts natively (export.lua handles them instead), else "gfm". */
export async function gfmReader(pandocPath: string): Promise<string> {
  const cached = readerCache.get(pandocPath);
  if (cached) return cached;
  const r = await runProcess(pandocPath, ['--list-extensions=gfm']);
  if (r.code !== 0) throw new Error(`Pandoc does not start (${pandocPath}): ${r.stderr.trim()}`);
  const reader = /alerts\s*$/m.test(r.stdout) ? 'gfm-alerts' : 'gfm';
  readerCache.set(pandocPath, reader);
  return reader;
}

export async function pandocVersion(pandocPath: string): Promise<string> {
  const r = await runProcess(pandocPath, ['--version']);
  return r.stdout.split(/\r?\n/)[0] ?? '';
}

/** Environment variables read by export.lua */
export function filterEnv(project: Project, exported: string[]): NodeJS.ProcessEnv {
  // file:///C:/path on Windows, file:///home/path on Linux: export.lua prepends "file://"
  const rootUrl = pathToFileURL(project.root).pathname.replace(/\/$/, '');
  return {
    ...process.env,
    EXPORT_ROOT: rootUrl,
    EXPORT_FILES: exported.join('\n'),
    EXPORT_EXCLUDE_START: project.config.excludeZone.start,
    EXPORT_EXCLUDE_STOP: project.config.excludeZone.stop,
    EXPORT_LANG: project.config.lang,
  };
}

function pandocArgs(reader: string, rel: string, res: Resources, extra: string[] = []): string[] {
  const id = fileId(rel);
  return [
    '-f', reader, '-t', 'html5', '--wrap=none', '--columns=10000',
    `--id-prefix=${id}--`, `--lua-filter=${join(res.assetsDir, 'export.lua')}`, '-M', `filepath=${rel}`,
    ...extra,
  ];
}

function collectStderr(stderr: string, rel: string, warnings: Warning[]) {
  for (const line of stderr.split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const message = t.replace(/^\[export\.lua\]\s*(WARNING:\s*)?/, '');
    // the filter's own warnings have a code; Pandoc's are shown as they are
    const zone = /^(\S+) without (\S+) in /.exec(message);
    warnings.push({
      source: 'pandoc', severity: 'warning', file: rel, message,
      ...(zone ? { code: 'zoneNotClosed', args: [zone[1], zone[2]] } : { code: 'pandoc', args: [message] }),
    });
  }
}

/** Converts one Markdown file (read from disk, or `text` when given) to an HTML fragment. */
export async function convertFile(
  project: Project, rel: string, res: Resources, warnings: Warning[], text?: string, env: NodeJS.ProcessEnv = {},
): Promise<string> {
  const reader = await gfmReader(res.pandocPath);
  const args = pandocArgs(reader, rel, res);
  if (text === undefined) args.unshift(rel);
  const r = await runProcess(res.pandocPath, args, {
    cwd: project.root, env: { ...filterEnv(project, project.files), ...env }, input: text,
  });
  collectStderr(r.stderr, rel, warnings);
  if (r.code !== 0) throw new Error(`Pandoc failed on ${rel}: ${r.stderr.trim()}`);
  return r.stdout;
}

/** Converts all files of the project, a few at a time. Fragments are returned in the project order. */
export async function convertAll(project: Project, res: Resources, warnings: Warning[]): Promise<string[]> {
  const out = new Array<string>(project.files.length);
  const limit = Math.max(1, Math.min(6, cpus().length));
  let next = 0;
  const worker = async () => {
    while (next < project.files.length) {
      const i = next++;
      const w: Warning[] = [];
      out[i] = await convertFile(project, project.files[i], res, w);
      warnings.push(...w);
    }
  };
  await Promise.all(Array.from({ length: limit }, worker));
  return out;
}

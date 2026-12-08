// Command line: bindmd --export [<folder|file.md>] [-o <file.pdf>] [--config <file.yaml>] [--as-project] [--keep] [--open]
// Generates the PDF without showing any window (without a folder or file: the current folder). Exit code 0 on success, 1 on error.
import { shell } from 'electron';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { defaultPdfName, ExportBlocked, exportPdf, loadProject, pdfFolder, type Warning } from '@bindmd/core';
import { uiLanguage } from './language.js';
import { ElectronPrinter } from './printer.js';
import { resolveResources } from './resources.js';

export interface CliArgs {
  export?: string;
  output?: string;
  config?: string;
  asProject: boolean;
  keep: boolean;
  open: boolean;
  /** File or folder to open in the interface */
  open_target?: string;
}

export function parseArgs(argv: string[]): CliArgs {
  const a: CliArgs = { asProject: false, keep: false, open: false };
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i];
    if (v === '--export') {
      // the folder or file is optional: without it, the current folder
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('-')) { a.export = next; i++; } else a.export = '.';
    }
    else if (v === '-o' || v === '--output') a.output = argv[++i];
    else if (v === '--config') a.config = argv[++i];
    else if (v === '--as-project') a.asProject = true;
    else if (v === '--keep') a.keep = true;
    else if (v === '--open') a.open = true;
    else if (!v.startsWith('-') && !a.open_target) a.open_target = v;
  }
  return a;
}

const formatWarning = (w: Warning) =>
  `${w.severity.toUpperCase()} [${w.source}]${w.file ? ` ${w.file}${w.line ? ':' + w.line : ''}` : ''}${w.rule ? ` ${w.rule}` : ''}: ${w.message}`;

export async function runExport(args: CliArgs): Promise<number> {
  const t00 = Date.now();
  const log = (s: string) => process.stdout.write(`[${((Date.now() - t00) / 1000).toFixed(1).padStart(5)} s] ${s}\n`);
  try {
    const res = resolveResources();
    const t0 = Date.now();
    const project = await loadProject(resolve(args.export!), { externalConfig: args.config, asProject: args.asProject, lang: uiLanguage() });
    log(`Project: ${project.root}`);
    log(`Title: ${project.title}${project.version ? `  Version: ${project.version}` : ''}  Files: ${project.files.length}`);
    const result = await exportPdf(project, new ElectronPrinter(), res, { keepBuild: args.keep, onProgress: log });
    const out = args.output
      ? (isAbsolute(args.output) ? args.output : resolve(args.output))
      : join(pdfFolder(project), defaultPdfName(project));
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, result.pdf);
    for (const w of result.warnings) log(formatWarning(w));
    if (result.buildDir) log(`Intermediate files: ${result.buildDir}`);
    log(`Created: ${out} (${result.pages} pages, ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    if (args.open) await shell.openPath(out);
    return 0;
  } catch (e) {
    if (e instanceof ExportBlocked) {
      process.stderr.write('ERROR: the print settings overlap in the footer; fix them and export again:\n');
      for (const p of e.problems) process.stderr.write(`  - ${p.message}\n`);
      return 1;
    }
    process.stderr.write(`ERROR: ${(e as Error).stack ?? e}\n`);
    return 1;
  }
}

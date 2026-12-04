// Live preview of one Markdown file: same Pandoc conversion and filter as the PDF, with links to other files kept
// clickable and local images served by the host (the app uses bmd://workspace/...).
import { convertFile } from '../pandoc/pandoc.js';
import type { Project, Resources, Warning } from '../types.js';

export interface PreviewOptions {
  /** URL prefix for local images, followed by the path relative to the project root */
  imageBase: string;
}

export interface PreviewResult {
  /** HTML fragment of the file (to place inside <main class="markdown-body"><section class="doc">) */
  html: string;
  warnings: Warning[];
}

/** Converts the current text of `rel` (path relative to the project root), even if not saved yet. */
export async function renderPreview(
  project: Project, rel: string, text: string, res: Resources, opts: PreviewOptions,
): Promise<PreviewResult> {
  const warnings: Warning[] = [];
  const html = await convertFile(project, rel, res, warnings, text, {
    EXPORT_PREVIEW: '1',
    EXPORT_IMAGE_BASE: opts.imageBase.replace(/\/+$/, ''),
  });
  return { html, warnings };
}

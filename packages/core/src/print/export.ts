// Project → PDF. Two passes, as in the original md2pdf: the first prints a draft with invisible markers in the
// headings and reads the page of each heading with pdf.js; the second writes the numbers into the table of
// contents and prints the final PDF. Between the two, the last page of a chapter left with only a few lines is
// balanced with the page before (balancePages in page.js), with the markers of the blocks. A last step lays the header/footer overlay (printed by the same browser)
// over every page with pdf-lib.
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import { BANDS, computeGeometry, ExportBlocked, FOOTER_CLASHES, PX_PER_MM, type Geometry } from '../build/geometry.js';
import { assembleHtml, esc, fontFaceCss, today, tocTitleFor } from '../build/html.js';
import { convertAll } from '../pandoc/pandoc.js';
import type { Project, Resources, Warning } from '../types.js';
import { addOutline, type OutlineItem } from './outline.js';
import { call, type PdfOptions, type Printer, type PrintPage } from './printer.js';

export interface ExportOptions {
  /** Keep the temporary folder with the intermediate HTML (its path is returned) */
  keepBuild?: boolean;
  /** Progress messages (English, for logs) with the stage they belong to (for interfaces) */
  onProgress?: (message: string, stage: ExportStage) => void;
}

/** Export stages in order: Pandoc, layout and draft, heading pages, final print, header and footer. */
export type ExportStage = 'pandoc' | 'layout' | 'pages' | 'final' | 'overlay';

export interface ExportResult {
  pdf: Uint8Array;
  pages: number;
  warnings: Warning[];
  buildDir?: string;
}

interface Section { page: number; text: string }

interface MarkerPos { page: number; y: number | null; mm: number }

/**
 * Page (1-based, 0 = not found) and place of the first of each invisible marker in the PDF text: @@H<n>@@ of the
 * headings, @@B<n>@@ of the blocks. y = baseline in PDF points from the bottom, mm = the same from the top.
 */
async function readMarkers(pdf: Uint8Array, counts: { H: number; B: number }): Promise<{ H: MarkerPos[]; B: MarkerPos[] }> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(pdf), useSystemFonts: true, verbosity: 0,
  }).promise;
  const none = (n: number) => Array.from({ length: n }, (): MarkerPos => ({ page: 0, y: null, mm: 0 }));
  const found = { H: none(counts.H), B: none(counts.B) };
  for (let p = 1; p <= doc.numPages; p++) {
    const pg = await doc.getPage(p);
    const pageTop = pg.view[3];
    const tc = await pg.getTextContent();
    // the markers may be split over several text items: join the text and map offsets back to items
    let text = '';
    const starts: { at: number; y: number }[] = [];
    for (const i of tc.items) {
      if (!('str' in i)) continue;
      starts.push({ at: text.length, y: i.transform[5] });
      text += i.str;
    }
    for (const m of text.matchAll(/@@([HB])(\d+)@@/g)) {
      const list = found[m[1] as 'H' | 'B'];
      const n = Number(m[2]);
      if (n < list.length && list[n].page === 0) {
        let y: number | null = null;
        for (const s of starts) { if (s.at <= m.index) y = s.y; else break; }
        list[n] = { page: p, y, mm: y === null ? 0 : ((pageTop - y) * 25.4) / 72 };
      }
    }
  }
  await doc.cleanup();
  return found;
}

export function fillTemplate(t: string, vars: Record<string, string | number>): string {
  return t.replace(/\{(\w+)\}/g, (all, k: string) => (k in vars ? String(vars[k]) : all));
}

const pdfOptions = (g: Geometry): PdfOptions => ({
  widthMm: g.widthMm, heightMm: g.heightMm, margin: g.margin, printBackground: true,
});

/** HTML of the overlay document: empty pages filled by buildOverlay() in page.js. */
function overlayHtml(g: Geometry, res: Resources): string {
  const mm = (n: number) => `${n.toFixed(3)}mm`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
${fontFaceCss(res)}
@page { size: ${mm(g.widthMm)} ${mm(g.heightMm)}; margin: 0; }
html, body { margin: 0; padding: 0; background: transparent; }
.pg { width: ${mm(g.widthMm)}; height: ${mm(g.heightMm)}; overflow: hidden; break-after: page; }
.pg:last-child { break-after: auto; }
svg { display: block; font-family: "Noto Sans", "Noto Color Emoji", sans-serif; }
</style></head><body><div id="pages"></div>
<script src="${pathToFileURL(join(res.assetsDir, 'page.js')).href}"></script></body></html>`;
}

async function printOverlay(
  printer: Printer, project: Project, g: Geometry, res: Resources, dir: string, pageCount: number, sections: Section[],
): Promise<Uint8Array> {
  const c = project.config;
  const firstSectionPage = sections.length ? sections[0].page : Infinity;
  const tocTitle = c.toc ? tocTitleFor(project) : '';
  const base = {
    title: project.title, subtitle: c.subtitle, author: project.author, version: project.version, date: today(), pages: pageCount,
  };
  const pages = [];
  for (let n = 1; n <= pageCount; n++) {
    let section = '';
    if (n < firstSectionPage) section = tocTitle;
    else for (const s of sections) { if (s.page <= n) section = s.text; else break; }
    // a chapter with the title of the document (README's first heading) would repeat it: no section there
    if (section.trim() === base.title.trim()) section = '';
    const vars = { ...base, page: n, section };
    const footer: Record<string, string> = {
      left: fillTemplate(c.footer.left, vars),
      center: fillTemplate(c.footer.center, vars),
      right: fillTemplate(c.footer.right, vars),
    };
    if (c.footer.pageNumber !== 'off') footer[c.footer.pageNumber] = fillTemplate(c.footer.pageFormat, vars);
    const first = n === 1;   // first page: logo only, no header texts
    pages.push({
      left: first ? '' : fillTemplate(c.header.left, vars).replace(/\s+/g, ' ').trim(),
      right: first ? '' : fillTemplate(c.header.right, vars).replace(/\s+/g, ' ').trim(),
      line: !first,
      logo: true,
      footer,
    });
  }
  const ptToMm = 25.4 / 72;
  const data = {
    w: g.widthMm, h: g.heightMm, margin: g.margin,
    headerLine: g.headerLineMm,
    headerBaseline: g.headerBaselineMm,
    footerBaseline: BANDS.footerBaseline,
    headerFont: BANDS.headerFontPt * ptToMm,
    footerFont: BANDS.footerFontPt * ptToMm,
    color: '#59636e',
    ruleColor: '#d1d9e0',
    logo: g.logo ? { url: pathToFileURL(g.logo.path).href, w: g.logo.widthMm, h: g.logo.heightMm } : null,
    footerImage: g.footerImage
      ? { url: pathToFileURL(g.footerImage.path).href, w: g.footerImage.widthMm, h: g.footerImage.heightMm, slot: g.footerImage.slot }
      : null,
    pages,
  };
  const file = join(dir, 'overlay.html');
  await writeFile(file, overlayHtml(g, res), 'utf8');
  const page = await printer.open(pathToFileURL(file).href, { width: Math.round(g.widthMm * PX_PER_MM), height: 1000 });
  try {
    await page.evaluate(call('buildOverlay', data));
    return await page.pdf({ widthMm: g.widthMm, heightMm: g.heightMm, margin: { top: 0, bottom: 0, left: 0, right: 0 }, printBackground: false });
  } finally {
    await page.close();
  }
}

/** Lays every overlay page over the corresponding page of the document and adds the bookmarks. */
async function mergeOverlay(docBytes: Uint8Array, overlayBytes: Uint8Array, outline: OutlineItem[]): Promise<Uint8Array> {
  const doc = await PDFDocument.load(docBytes);
  const overlay = await PDFDocument.load(overlayBytes);
  const n = Math.min(doc.getPageCount(), overlay.getPageCount());
  const embedded = await doc.embedPdf(overlay, Array.from({ length: n }, (_, i) => i));
  doc.getPages().forEach((pg, i) => {
    if (i >= n) return;
    const { width, height } = pg.getSize();
    pg.drawPage(embedded[i], { x: 0, y: 0, width, height });
  });
  addOutline(doc, outline);
  return doc.save();
}

async function twoPassPrint(page: PrintPage, project: Project, g: Geometry, warnings: Warning[], progress: (m: string, s: ExportStage) => void) {
  const c = project.config;
  progress('  waiting for fonts and images', 'layout');
  await page.evaluate(call('ready'));
  progress('  code colors', 'layout');
  await page.evaluate(call('codeColors'));
  await page.evaluate(call('partialTasks'));
  await page.evaluate(call('openDetails'));

  // Blocks taller than 40% of the text area may split across pages; smaller ones stay whole.
  await page.evaluate(call('markBreakable', 0.4 * g.contentHeightMm * PX_PER_MM));

  // Pass 1: sections, invisible markers, draft
  const depth = c.toc ? c.tocDepth : 1;
  const { ids, levels, texts, entries } = await page.evaluate<{
    ids: string[]; levels: number[]; texts: string[]; entries: { idx: number; text: string }[];
  }>(call('prepareHeadings', depth));
  const blockCount = await page.evaluate<number>(call('markBlocks'));
  await page.evaluate(call('fillDots'));
  progress('  draft', 'layout');
  const draft = await page.pdf(pdfOptions(g));
  progress('  reading heading pages', 'pages');
  const found = await readMarkers(draft, { H: ids.length, B: blockCount });
  const marks = found.H;

  // Last pages of chapters with only a few lines: cut the page before earlier (same number of pages)
  const balanced = await page.evaluate<{ changed: number; heads: { i: number; page: number; mm: number }[] }>(call('balancePages', {
    blocks: found.B.map((m) => ({ page: m.page, mm: m.mm })),
    heads: marks.map((m) => ({ page: m.page, mm: m.mm })),
    contentTopMm: g.margin.top,
    contentHeightMm: g.contentHeightMm,
  }));
  const pageHeightPt = (g.heightMm * 72) / 25.4;
  for (const h of balanced.heads) marks[h.i] = { page: h.page, mm: h.mm, y: pageHeightPt - (h.mm * 72) / 25.4 };
  if (balanced.changed) progress(`  balanced the last page of ${balanced.changed} chapters`, 'pages');
  const pages = marks.map((m) => m.page);
  const missing = pages.filter((x) => x === 0).length;
  if (missing) warnings.push({ source: 'print', severity: 'warning', code: 'headingPagesMissing', args: [missing], message: `page not found for ${missing} headings` });

  // Pass 2: page numbers in the table of contents, markers removed, final PDF
  await page.evaluate(call('setPageNumbers', ids, pages.map((p) => (p ? String(p) : ''))));
  await page.evaluate(call('fillDots'));   // the width of the numbers changed: recompute the dots
  progress('  final', 'final');
  const finalPdf = await page.pdf(pdfOptions(g));
  const sections = entries
    .map((e) => ({ page: pages[e.idx], text: e.text }))
    .filter((s) => s.page > 0)
    .sort((a, b) => a.page - b.page);
  const outline: OutlineItem[] = marks.map((m, i) => ({ level: levels[i], title: texts[i], page: m.page, y: m.y }));
  return { finalPdf, sections, outline };
}

export async function exportPdf(project: Project, printer: Printer, res: Resources, opts: ExportOptions = {}): Promise<ExportResult> {
  const progress = opts.onProgress ?? (() => {});
  const warnings: Warning[] = [...project.warnings];
  if (!project.files.length) throw new Error('No Markdown files to export');

  const dir = await mkdtemp(join(tmpdir(), 'bindmd-'));
  try {
    // image paths of the configuration are already relative to the root (config/load.ts)
    const before = warnings.length;
    const g = await computeGeometry(project.config, project.root, warnings);
    const blocking = warnings.slice(before).filter((w) => w.code && FOOTER_CLASHES.has(w.code));
    if (blocking.length) throw new ExportBlocked(blocking);

    progress(`Pandoc: ${project.files.length} files`, 'pandoc');
    const fragments = await convertAll(project, res, warnings);
    let html = await assembleHtml(project, fragments, g, res);
    const script = (f: string) => `<script src="${esc(pathToFileURL(join(res.assetsDir, f)).href)}"></script>`;
    html = html.replace('</body>', `${script('code-colors.js')}\n${script('page.js')}\n</body>`);
    const htmlFile = join(dir, 'document.html');
    await writeFile(htmlFile, html, 'utf8');

    progress('Printing', 'layout');
    const viewport = { width: Math.round(g.contentWidthMm * PX_PER_MM), height: 1000 };
    const page = await printer.open(pathToFileURL(htmlFile).href, viewport);
    progress('  page loaded', 'layout');
    let result;
    try {
      result = await twoPassPrint(page, project, g, warnings, progress);
    } finally {
      await page.close();
    }

    progress('Header and footer', 'overlay');
    const doc = await PDFDocument.load(result.finalPdf);
    const pageCount = doc.getPageCount();
    const overlay = await printOverlay(printer, project, g, res, dir, pageCount, result.sections);
    progress('  merging', 'overlay');
    const pdf = await mergeOverlay(result.finalPdf, overlay, result.outline);
    return { pdf, pages: pageCount, warnings, buildDir: opts.keepBuild ? dir : undefined };
  } finally {
    if (!opts.keepBuild) await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

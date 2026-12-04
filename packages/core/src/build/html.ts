// Assembly of the single HTML document printed to PDF: generated CSS, cover page, table of contents, documents.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fileId } from '../pandoc/pandoc.js';
import type { Project, Resources } from '../types.js';
import type { Geometry } from './geometry.js';

export const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const fileUrl = (p: string) => pathToFileURL(p).href;

export function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Default table-of-contents title for the document language. */
export function tocTitleFor(project: Project): string {
  if (project.config.tocTitle.trim()) return project.config.tocTitle.trim();
  return project.config.lang.toLowerCase().startsWith('it') ? 'Indice' : 'Table of Contents';
}

/** @font-face rules for the embedded fonts. */
export function fontFaceCss(res: Resources): string {
  const f = (file: string) => `url("${fileUrl(join(res.fontsDir, file))}") format("truetype")`;
  return `
@font-face { font-family: "Noto Sans"; src: ${f('NotoSans.ttf')}; font-weight: 100 900; font-stretch: 62.5% 100%; font-style: normal; }
@font-face { font-family: "Noto Sans"; src: ${f('NotoSans-Italic.ttf')}; font-weight: 100 900; font-stretch: 62.5% 100%; font-style: italic; }
@font-face { font-family: "JetBrains Mono"; src: ${f('JetBrainsMono.ttf')}; font-weight: 100 800; font-style: normal; }
@font-face { font-family: "JetBrains Mono"; src: ${f('JetBrainsMono-Italic.ttf')}; font-weight: 100 800; font-style: italic; }
@font-face { font-family: "Noto Color Emoji"; src: ${f('NotoColorEmoji.ttf')}; }
`;
}

/** @page and layout variables derived from the geometry. */
export function pageCss(g: Geometry): string {
  const mm = (n: number) => `${n.toFixed(2)}mm`;
  // the cover page fills the text area, minus a small allowance so that it never spills onto a second page
  return `
@page { size: ${mm(g.widthMm)} ${mm(g.heightMm)}; margin: ${mm(g.margin.top)} ${mm(g.margin.right)} ${mm(g.margin.bottom)} ${mm(g.margin.left)}; }
:root { --titlepage-height: ${mm(Math.max(50, g.contentHeightMm - 11))}; }
`;
}

/** Script run in the page: builds the table of contents from the headings up to `depth`. */
function tocScript(depth: number): string {
  const sel = Array.from({ length: depth }, (_, i) => `section.doc h${i + 1}`).join(', ');
  return `<script>
(function () {
  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }
  var list = document.getElementById('toc-list');
  if (!list) return;
  var html = '';
  document.querySelectorAll(${JSON.stringify(sel)}).forEach(function (h) {
    if (!h.id) return;
    html += '<li class="toc-' + h.tagName.charAt(1) + '"><a href="#' + h.id + '"><span class="t">' + esc(h.textContent) +
      '</span><span class="dots"></span><span class="pn" data-id="' + esc(h.id) + '">00</span></a></li>';
  });
  list.innerHTML = '<ul>' + html + '</ul>';
})();
</script>`;
}

export async function assembleHtml(project: Project, fragments: string[], geometry: Geometry, res: Resources): Promise<string> {
  const c = project.config;
  const css = await readFile(join(res.assetsDir, 'github-pdf.css'), 'utf8');
  const parts: string[] = [];
  parts.push('<!DOCTYPE html>');
  parts.push(`<html lang="${esc(c.lang)}"><head><meta charset="utf-8"><title>${esc(project.title)}</title><style>`);
  parts.push(fontFaceCss(res), css, pageCss(geometry));
  parts.push(`</style></head><body${c.code.colors ? '' : ' class="mono-code"'}><main class="markdown-body">`);

  if (c.cover) {
    parts.push('<section class="titlepage">');
    parts.push(`<p class="tp-title">${esc(project.title)}</p>`);
    if (c.subtitle) parts.push(`<p class="tp-subtitle">${esc(c.subtitle)}</p>`);
    if (project.version) parts.push(`<p class="tp-version"><span>${esc(project.version)}</span></p>`);
    const meta: string[] = [];
    if (c.author) meta.push(esc(c.author));
    if (c.showDate) meta.push(today());
    if (meta.length) parts.push(`<p class="tp-meta">${meta.join(' &middot; ')}</p>`);
    parts.push('</section>');
  }
  if (c.toc) {
    parts.push(`<nav class="toc"><p class="toc-title">${esc(tocTitleFor(project))}</p><div id="toc-list"></div></nav>`);
  }
  project.files.forEach((f, i) => {
    parts.push(`<section class="doc" id="${fileId(f)}">`);
    parts.push(fragments[i]);
    parts.push('</section>');
  });
  if (c.toc) parts.push(tocScript(c.tocDepth));
  parts.push('</main></body></html>');
  return parts.join('\n');
}

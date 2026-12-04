// Development tool: checks a BindMD PDF and compares it with a reference PDF (for example one made by md2pdf).
// Usage: node scripts/compare-pdf.mjs <new.pdf> [reference.pdf]
// Checks: every table-of-contents entry points to a page that really contains that heading; the running header
// shows the right section; table-of-contents entries and headers match the reference (page numbers may differ).
import { readFileSync } from 'node:fs';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const norm = (s) => s.normalize('NFKC').replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/\s+/g, ' ').trim();
// comparison key without spaces: pdf.js splits ligatures (fi, fl) into separate items joined with spaces
const key = (s) => norm(s).replace(/\s+/g, '');

async function analyze(file) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(file)), verbosity: 0 }).promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const h = page.getViewport({ scale: 1 }).height;
    const items = (await page.getTextContent()).items.filter((i) => i.str.trim());
    // header: items in the top 13 mm; body: everything else above the footer
    const mm = (y) => ((h - y) / 72) * 25.4;
    const header = items.filter((i) => mm(i.transform[5]) < 13).sort((a, b) => a.transform[4] - b.transform[4]);
    const body = items.filter((i) => mm(i.transform[5]) >= 13 && mm(i.transform[5]) < (h / 72) * 25.4 - 10);
    pages.push({ header: header.map((i) => i.str), body: key(body.map((i) => i.str).join(' ')), bodyItems: body });
  }
  // Table of contents: lines "title . . . . number" on the pages after the cover until the entries end
  const toc = [];
  for (let p = 1; p < pages.length && p < 12; p++) {
    const lines = new Map();
    for (const i of pages[p].bodyItems) {
      const y = Math.round(i.transform[5]);
      lines.set(y, [...(lines.get(y) ?? []), i]);
    }
    let found = 0;
    for (const [, its] of [...lines].sort((a, b) => b[0] - a[0])) {
      its.sort((a, b) => a.transform[4] - b.transform[4]);
      const text = its.map((i) => i.str).join(' ');
      const m = /^(.*?)\s*(?:\.\s*){3,}\s*(\d+)$/.exec(text);
      if (m) { toc.push({ title: norm(m[1]), page: Number(m[2]) }); found++; }
    }
    if (!found && toc.length) break;
  }
  return { file, numPages: doc.numPages, pages, toc };
}

function checkToc(a) {
  const bad = [];
  for (const e of a.toc) {
    const page = a.pages[e.page - 1];
    if (!page || !page.body.includes(key(e.title).slice(0, 40))) bad.push(e);
  }
  return bad;
}

const [fileNew, fileRef] = process.argv.slice(2);
const A = await analyze(fileNew);
console.log(`${A.file}: ${A.numPages} pages, ${A.toc.length} table-of-contents entries`);
const bad = checkToc(A);
console.log(bad.length ? `TOC: ${bad.length} entries point to the wrong page:` : 'TOC: every entry points to the page of its heading');
bad.slice(0, 20).forEach((e) => console.log(`   "${e.title}" -> ${e.page}`));

if (fileRef) {
  const B = await analyze(fileRef);
  console.log(`${B.file}: ${B.numPages} pages, ${B.toc.length} table-of-contents entries`);
  const ta = A.toc.map((e) => key(e.title)), tb = B.toc.map((e) => key(e.title));
  const onlyA = ta.filter((t) => !tb.includes(t)), onlyB = tb.filter((t) => !ta.includes(t));
  console.log(onlyA.length || onlyB.length ? 'TOC entries differ:' : 'TOC entries: identical to the reference');
  onlyA.forEach((t) => console.log(`   only in new: ${t}`));
  onlyB.forEach((t) => console.log(`   only in reference: ${t}`));
  const sectionsOf = (X) => [...new Set(X.pages.slice(1).map((p) => key(p.header.slice(1).join(' '))).filter(Boolean))];
  const sa = sectionsOf(A), sb = sectionsOf(B);
  const same = sa.length === sb.length && sa.every((s, i) => s === sb[i]);
  console.log(same ? `Running header: same ${sa.length} sections in the same order` : 'Running header sections differ:');
  if (!same) { console.log('   new:', sa.join(' | ')); console.log('   ref:', sb.join(' | ')); }
  const delta = A.toc.map((e, i) => (B.toc[i] && key(B.toc[i].title) === key(e.title) ? e.page - B.toc[i].page : null)).filter((d) => d !== null);
  if (delta.length) console.log(`Page shift of headings vs reference: min ${Math.min(...delta)}, max ${Math.max(...delta)}`);
}

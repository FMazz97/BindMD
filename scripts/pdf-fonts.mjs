// Lists the fonts of a PDF by type: node scripts/pdf-fonts.mjs <file.pdf>
// Type 3 fonts are outlines without hinting (fine only for color emoji); text fonts should be Type0/CIDFontType2.
import { PDFDocument, PDFName, PDFDict } from 'pdf-lib';
import fs from 'node:fs';
const doc = await PDFDocument.load(fs.readFileSync(process.argv[2]));
const c = {};
for (const [, obj] of doc.context.enumerateIndirectObjects()) {
  if (obj instanceof PDFDict && obj.get(PDFName.of('Type'))?.toString() === '/Font') {
    const k = obj.get(PDFName.of('Subtype'))?.toString() + ' ' + (obj.get(PDFName.of('BaseFont'))?.toString() ?? '');
    c[k] = (c[k] ?? 0) + 1;
  }
}
console.log(c);

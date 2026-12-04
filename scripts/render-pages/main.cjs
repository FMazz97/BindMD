// Development tool: renders PDF pages to PNG with pdf.js inside Electron (no other tools needed).
// Usage: npx electron scripts/render-pages <file.pdf> <out-dir> <pages: 1,2,5-7> [scale]
const { app, BrowserWindow } = require('electron');
const { writeFileSync, mkdirSync, readFileSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

const [pdf, outDir, pagesArg = '1', scale = '1.5'] = process.argv.slice(2).filter((a) => !a.endsWith('render-pages'));
const pages = pagesArg.split(',').flatMap((p) => {
  const [a, b] = p.split('-').map(Number);
  return b ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [a];
});
const pdfjsDir = join(__dirname, '..', '..', 'node_modules', 'pdfjs-dist', 'build');

app.whenReady().then(async () => {
  mkdirSync(outDir, { recursive: true });
  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: false, webSecurity: false } });
  await win.loadURL('data:text/html,<canvas id=c></canvas>');
  const data = readFileSync(resolve(pdf)).toString('base64');
  const lib = pathToFileURL(join(pdfjsDir, 'pdf.mjs')).href;
  const worker = pathToFileURL(join(pdfjsDir, 'pdf.worker.mjs')).href;
  const result = await win.webContents.executeJavaScript(`(async () => {
    const pdfjs = await import(${JSON.stringify(lib)});
    pdfjs.GlobalWorkerOptions.workerSrc = ${JSON.stringify(worker)};
    const bytes = Uint8Array.from(atob(${JSON.stringify(data)}), (c) => c.charCodeAt(0));
    const doc = await pdfjs.getDocument({ data: bytes }).promise;
    const out = {};
    for (const n of ${JSON.stringify(pages)}) {
      if (n > doc.numPages) continue;
      const page = await doc.getPage(n);
      const vp = page.getViewport({ scale: ${Number(scale)} });
      const c = document.getElementById('c');
      c.width = vp.width; c.height = vp.height;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: ctx, canvas: c, viewport: vp }).promise;
      out[n] = c.toDataURL('image/png').split(',')[1];
    }
    return { out, numPages: doc.numPages };
  })()`);
  for (const [n, b64] of Object.entries(result.out)) writeFileSync(join(outDir, `page-${String(n).padStart(3, '0')}.png`), Buffer.from(b64, 'base64'));
  process.stdout.write(`${Object.keys(result.out).length} pages of ${result.numPages} rendered to ${outDir}\n`);
  app.exit(0);
});

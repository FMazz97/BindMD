// Draws resources/icons/icon.svg as PNG at every size the installer and Windows need, and packs them into icon.ico.
// Usage: npm run icons (runs this file with Electron, whose Chromium renders the SVG). The results are tracked by Git.
const { app, BrowserWindow } = require('electron');
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const DIR = join(__dirname, '..', 'resources', 'icons');
const ICO_SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256];

app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
  await win.loadURL('data:text/html,<body></body>');
  const svg = readFileSync(join(DIR, 'icon.svg'), 'utf8');
  /** PNG of the icon at size x size, transparent, drawn by a canvas */
  const png = async (size) => {
    const dataUrl = await win.webContents.executeJavaScript(`new Promise((ok, ko) => {
      const img = new Image();
      img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = ${size};
        const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, ${size}, ${size}); ok(c.toDataURL('image/png')); };
      img.onerror = ko;
      img.src = 'data:image/svg+xml;base64,' + ${JSON.stringify(Buffer.from(svg).toString('base64'))};
    })`);
    return Buffer.from(dataUrl.split(',')[1], 'base64');
  };
  const images = [];
  for (const s of ICO_SIZES) images.push({ size: s, data: await png(s) });
  writeFileSync(join(DIR, 'icon.png'), await png(512));
  // ICO: header, one 16-byte entry per image, then the PNG data (accepted by Windows Vista and later)
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, data }, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(size >= 256 ? 0 : size, e); head.writeUInt8(size >= 256 ? 0 : size, e + 1);
    head.writeUInt8(0, e + 2); head.writeUInt8(0, e + 3);
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(data.length, e + 8); head.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  writeFileSync(join(DIR, 'icon.ico'), Buffer.concat([head, ...images.map((i) => i.data)]));
  console.log(`icon.png (512) and icon.ico (${ICO_SIZES.join(', ')}) written in ${DIR}`);
  app.quit();
});

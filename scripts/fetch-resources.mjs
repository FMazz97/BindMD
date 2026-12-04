// Downloads the external resources bundled with BindMD into resources/ (not tracked by Git):
// Pandoc for the current platform and the embedded fonts with their licenses.
// Usage: node scripts/fetch-resources.mjs [--force]
// Every file is verified against the SHA-256 pinned below; set the value to '' to print the hash of a new version.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile, readdir, rename, cp } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RES = join(ROOT, 'resources');
const FORCE = process.argv.includes('--force');

const PANDOC_VERSION = '3.14';
const PANDOC = {
  'win32-x64': {
    url: `https://github.com/jgm/pandoc/releases/download/${PANDOC_VERSION}/pandoc-${PANDOC_VERSION}-windows-x86_64.zip`,
    sha256: '0144b96e8c7b023fd382ec5ef5bdc475e873f1019d6fa72502492df2c9a94a3b',
    exe: 'pandoc.exe',
  },
  'linux-x64': {
    url: `https://github.com/jgm/pandoc/releases/download/${PANDOC_VERSION}/pandoc-${PANDOC_VERSION}-linux-amd64.tar.gz`,
    sha256: 'c5f4720cdefb3f7bdc5d07202ef579feef0d1370773c873804dd8fdaa8c4f1b8',
    exe: 'pandoc',
  },
};

const GF = 'https://github.com/google/fonts/raw/ea38d571f5afd617cab890d5e86377c75ced3e99/ofl';   // pinned commit: files on main can change
const FONTS = [
  { file: 'NotoSans.ttf', url: `${GF}/notosans/NotoSans%5Bwdth%2Cwght%5D.ttf`, sha256: 'bfb7bb691513f12e734dc346c03a03f784912432d7e3fa8e56efcf906fe86b3d' },
  { file: 'NotoSans-Italic.ttf', url: `${GF}/notosans/NotoSans-Italic%5Bwdth%2Cwght%5D.ttf`, sha256: '58e6e0ebd1931b29a365aa2d3e2ee9a9e831a3af7cf3ad1462d4e72154f0b291' },
  { file: 'OFL-NotoSans.txt', url: `${GF}/notosans/OFL.txt`, sha256: 'cee9892f9f0cc8fe882c9e9537ee6a89621d86ee7ceaf70b02e2b2b1c25c061a' },
  { file: 'JetBrainsMono.ttf', url: `${GF}/jetbrainsmono/JetBrainsMono%5Bwght%5D.ttf`, sha256: '48715a42ec242c21e9f02692891e147d022299a52e48d5e413e1a942193ffeda' },
  { file: 'JetBrainsMono-Italic.ttf', url: `${GF}/jetbrainsmono/JetBrainsMono-Italic%5Bwght%5D.ttf`, sha256: '85ae2a5cd3f56baf1ce1c21a851322c58e3d8fbe8e8ad4a4d090a820dd7fe558' },
  { file: 'OFL-JetBrainsMono.txt', url: `${GF}/jetbrainsmono/OFL.txt`, sha256: 'b2fe5e8987594e9ffd1d2ca52a2f5d73eb8335243893c5d6254b5ad69269591d' },
  { file: 'NotoColorEmoji.ttf', url: `${GF}/notocoloremoji/NotoColorEmoji-Regular.ttf`, sha256: '4d82a18d8d95f60ba883ce242bbadbf84a576e987745dd7ba38d71c67cff2d73' },
  { file: 'OFL-NotoColorEmoji.txt', url: `${GF}/notocoloremoji/OFL.txt`, sha256: 'ac564676d10054a8445923dfc2dfb13c042d97888bd27c1b6ec6dfe89a9d8d62' },
];

const sha = (buf) => createHash('sha256').update(buf).digest('hex');

async function download(url, expected) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}: ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const got = sha(buf);
  if (expected && got !== expected) throw new Error(`SHA-256 mismatch for ${url}\n  expected ${expected}\n  got      ${got}`);
  if (!expected) console.log(`  (unpinned) sha256 ${got}  ${url}`);
  return buf;
}

async function fetchFonts() {
  const dir = join(RES, 'fonts');
  await mkdir(dir, { recursive: true });
  for (const f of FONTS) {
    const dest = join(dir, f.file);
    if (existsSync(dest) && !FORCE) continue;
    console.log(`Font: ${f.file}`);
    await writeFile(dest, await download(f.url, f.sha256));
  }
}

async function fetchPandoc() {
  const key = `${process.platform}-${process.arch}`;
  const p = PANDOC[key];
  if (!p) throw new Error(`No Pandoc build configured for ${key}`);
  const dir = join(RES, 'pandoc', key);
  if (existsSync(join(dir, p.exe)) && !FORCE) return;
  console.log(`Pandoc ${PANDOC_VERSION} (${key})`);
  const buf = await download(p.url, p.sha256);
  const work = join(tmpdir(), `bindmd-pandoc-${Date.now()}`);
  await mkdir(work, { recursive: true });
  const archive = join(work, p.url.split('/').pop());
  await writeFile(archive, buf);
  // Windows: the system bsdtar reads .zip (GNU tar from Git would read "C:" as a remote host)
  const tar = process.platform === 'win32' ? join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
  execFileSync(tar, ['-xf', archive.split(/[\\/]/).pop()], { cwd: work });
  const top = (await readdir(work, { withFileTypes: true })).find((e) => e.isDirectory());
  if (!top) throw new Error('Unexpected Pandoc archive layout');
  const src = join(work, top.name);
  const exeSrc = existsSync(join(src, p.exe)) ? join(src, p.exe) : join(src, 'bin', p.exe);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  await rename(exeSrc, join(dir, p.exe)).catch(() => cp(exeSrc, join(dir, p.exe)));
  for (const name of await readdir(src)) {
    if (/^(COPYING|COPYRIGHT|LICENSE)/i.test(name) || /\.(txt|rtf)$/i.test(name)) await cp(join(src, name), join(dir, name));
  }
  await writeFile(join(dir, 'VERSION'), PANDOC_VERSION + '\n');
  await rm(work, { recursive: true, force: true });
}

await fetchPandoc();
await fetchFonts();
console.log('Resources ready in', RES);

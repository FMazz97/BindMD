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
// Static fonts, not variable ones: Chromium writes variable fonts into the PDF as Type 3 fonts (outlines without
// hinting), which Acrobat renders thicker and blurrier. Static instances become real TrueType fonts.
const NOTO = 'https://raw.githubusercontent.com/notofonts/notofonts.github.io/1849072fd17c2f59a818adde39331cddbbf77bec/fonts/NotoSans/hinted/ttf';
const JBM = 'https://raw.githubusercontent.com/JetBrains/JetBrainsMono/19371302b95d218af43299bce79ddbddd0bc364d/fonts/ttf';
const FONTS = [
  { file: 'NotoSans-Regular.ttf', url: `${NOTO}/NotoSans-Regular.ttf`, sha256: '478c558ea716033cd60c03438f628dfa75694dcf6b5f6d505a2f05fd2b4f3823' },
  { file: 'NotoSans-Italic.ttf', url: `${NOTO}/NotoSans-Italic.ttf`, sha256: '467e3f89eeca4108bb8710a2b9e0cf2281ac56d5b0609211a83776d0505eecb5' },
  { file: 'NotoSans-SemiBold.ttf', url: `${NOTO}/NotoSans-SemiBold.ttf`, sha256: 'a4e91fd530ac2b4ef5367240144ff37d7d65d66cf76f2e9a2187b93c676f92d0' },
  { file: 'NotoSans-SemiBoldItalic.ttf', url: `${NOTO}/NotoSans-SemiBoldItalic.ttf`, sha256: '62b9a66fb79be097ace62febeb884eeaec0e7440cb9e92f5c31db4eeae263e64' },
  { file: 'NotoSans-Bold.ttf', url: `${NOTO}/NotoSans-Bold.ttf`, sha256: '1df075a380fc7cb898acf64c1f7b3b4dd780de3caa860178bf929de35817a913' },
  { file: 'NotoSans-BoldItalic.ttf', url: `${NOTO}/NotoSans-BoldItalic.ttf`, sha256: '1b602a9d6353be42c91df097a4857b69fa2696f26703d7a33b54a15d87c2622c' },
  { file: 'OFL-NotoSans.txt', url: `${GF}/notosans/OFL.txt`, sha256: 'cee9892f9f0cc8fe882c9e9537ee6a89621d86ee7ceaf70b02e2b2b1c25c061a' },
  { file: 'JetBrainsMono-Regular.ttf', url: `${JBM}/JetBrainsMono-Regular.ttf`, sha256: 'e6fd0d7e91550b3ed2b735d4312474362c4716edc4fc0577a0f61ed782d5aed1' },
  { file: 'JetBrainsMono-Italic.ttf', url: `${JBM}/JetBrainsMono-Italic.ttf`, sha256: '6dc8e1322d4b2013b64e277bf66abc6748207c46a590471d4296876c2c235d0c' },
  { file: 'JetBrainsMono-Bold.ttf', url: `${JBM}/JetBrainsMono-Bold.ttf`, sha256: 'd22c4f3821d725eb01210d278d95dfcfcaadc34699a06658d47c8a5cc5830ada' },
  { file: 'JetBrainsMono-BoldItalic.ttf', url: `${JBM}/JetBrainsMono-BoldItalic.ttf`, sha256: 'cec9b489af5c98a94cb8d8d8708ef1640cca0f296b207de1f50b2dd95e967bdf' },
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
    // A file already present is kept only if it is the pinned one (same name, different version otherwise)
    if (existsSync(dest) && !FORCE && sha(await readFile(dest)) === f.sha256) continue;
    console.log(`Font: ${f.file}`);
    await writeFile(dest, await download(f.url, f.sha256));
  }
  // Files of earlier versions of this list (they would end up in the installer)
  const keep = new Set(FONTS.map((f) => f.file));
  for (const name of await readdir(dir)) {
    if (!keep.has(name)) { console.log(`Font removed: ${name}`); await rm(join(dir, name)); }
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

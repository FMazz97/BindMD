// Downloads the public test projects into test/external/ (not in Git), at fixed versions:
//   - dual-framework-library-guide, tag 1.1.0, with the PDF produced by md2pdf (release asset) as reference
// Requires git. Usage: npm run fetch-test-projects
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dest = join(root, 'test', 'external');

const PROJECTS = [
  {
    name: 'dual-framework-library-guide',
    repo: 'https://github.com/FMazz97/dual-framework-library-guide.git',
    tag: '1.1.0',
    commit: '58d5b6566f3a12b44ad2edab157c2301b9f7432c',
    reference: {
      url: 'https://github.com/FMazz97/dual-framework-library-guide/releases/download/1.1.0/Dual-Framework_Library_Guide_1.1.0.pdf',
      file: 'Dual-Framework_Library_Guide_1.1.0.pdf',
      sha256: '7c1dc352b7ad76c3d56e04a6430126c5979b0b1dd5fcfab6795f4d7357f52d72',
    },
  },
];

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

mkdirSync(dest, { recursive: true });
for (const p of PROJECTS) {
  const dir = join(dest, p.name);
  if (existsSync(dir)) {
    console.log(`${p.name}: already present`);
  } else {
    console.log(`${p.name}: cloning tag ${p.tag}`);
    git(['-c', 'advice.detachedHead=false', 'clone', '--quiet', '--depth', '1', '--branch', p.tag, p.repo, dir]);
  }
  const head = git(['rev-parse', 'HEAD'], dir);
  if (head !== p.commit) throw new Error(`${p.name}: HEAD is ${head}, expected ${p.commit} (tag ${p.tag} moved?)`);

  const ref = join(dest, p.reference.file);
  if (existsSync(ref) && sha256(readFileSync(ref)) === p.reference.sha256) {
    console.log(`${p.reference.file}: already present`);
    continue;
  }
  console.log(`${p.reference.file}: downloading`);
  const res = await fetch(p.reference.url);
  if (!res.ok) throw new Error(`${p.reference.url}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const got = sha256(buf);
  if (got !== p.reference.sha256) throw new Error(`${p.reference.file}: SHA-256 ${got}, expected ${p.reference.sha256}`);
  writeFileSync(ref, buf);
}
console.log(`Test projects in ${dest}`);

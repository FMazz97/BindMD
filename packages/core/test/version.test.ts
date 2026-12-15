import * as fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import git from 'isomorphic-git';
import { afterAll, describe, expect, it } from 'vitest';
import { dayText, latestGitTag, latestTagAuthors, latestTagDate } from '../src/project/version.js';
import { loadProject } from '../src/project/project.js';

const dir = fs.mkdtempSync(join(tmpdir(), 'bindmd-git-'));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

async function commit(name: string, n: number) {
  fs.writeFileSync(join(dir, 'README.md'), `# Doc\n\n${n}\n`);
  await git.add({ fs, dir, filepath: 'README.md' });
  await git.commit({ fs, dir, message: `c${n}`, author: { name, email: `${n}@x`, timestamp: 1700000000 + n, timezoneOffset: 0 } });
}

describe('author from Git', () => {
  it('who made the latest tag, or every author up to it in alphabetical order', async () => {
    await git.init({ fs, dir, defaultBranch: 'main' });
    await commit('Zeno', 1);
    await commit('anna', 2);
    await commit('Zeno', 3);
    await git.annotatedTag({ fs, dir, ref: 'v1.0', message: 'v1.0', tagger: { name: 'Carla', email: 'c@x', timestamp: 1700000010, timezoneOffset: 0 } });
    await commit('Dario', 4);   // after the tag: not counted
    expect(await latestGitTag(dir)).toBe('v1.0');
    expect(await latestTagAuthors(dir)).toBe('Carla');
    expect(await latestTagAuthors(dir, true)).toBe('anna; Carla; Zeno');

    let p = await loadProject(dir);
    expect(p.author).toBe('Carla');
    fs.writeFileSync(join(dir, 'bindmd.yaml'), 'authorFromGitAll: true\n');
    p = await loadProject(dir);
    expect(p.author).toBe('anna; Carla; Zeno');
    fs.writeFileSync(join(dir, 'bindmd.yaml'), 'author: Me\nauthorFromGitAll: true\n');
    expect((await loadProject(dir)).author).toBe('Me');
    fs.writeFileSync(join(dir, 'bindmd.yaml'), 'authorFromGit: false\n');
    expect((await loadProject(dir)).author).toBe('');
  });

  it('date: written, else today or the day of the latest tag, or none', async () => {
    const tagDay = dayText(new Date(1700000010 * 1000));   // the tagger's time of the annotated tag v1.0
    expect(await latestTagDate(dir)).toBe(tagDay);
    fs.writeFileSync(join(dir, 'bindmd.yaml'), 'title: T\n');
    expect((await loadProject(dir)).date).toBe(dayText(new Date()));
    fs.writeFileSync(join(dir, 'bindmd.yaml'), 'dateFromTag: true\n');
    expect((await loadProject(dir)).date).toBe(tagDay);
    fs.writeFileSync(join(dir, 'bindmd.yaml'), 'date: Dicembre 2026\ndateFromTag: true\n');
    expect((await loadProject(dir)).date).toBe('Dicembre 2026');
    fs.writeFileSync(join(dir, 'bindmd.yaml'), 'dateAuto: false\n');
    expect((await loadProject(dir)).date).toBe('');
  });
});

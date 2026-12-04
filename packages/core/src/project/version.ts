// Latest Git tag reachable from HEAD (like "git describe --tags --abbrev=0"), read with isomorphic-git so that
// Git does not need to be installed. Returns '' when the folder is not in a repository or has no tags.
import * as fs from 'node:fs';
import git from 'isomorphic-git';

export async function latestGitTag(dir: string): Promise<string> {
  try {
    const gitdir = await git.findRoot({ fs, filepath: dir });
    const tags = await git.listTags({ fs, dir: gitdir });
    if (!tags.length) return '';

    // tag -> commit (annotated tags are peeled)
    const byCommit = new Map<string, string[]>();
    for (const tag of tags) {
      let oid = await git.resolveRef({ fs, dir: gitdir, ref: `refs/tags/${tag}` });
      for (let i = 0; i < 5; i++) {
        const obj = await git.readObject({ fs, dir: gitdir, oid });
        if (obj.type !== 'tag') break;
        oid = (obj.object as { object: string }).object;
      }
      byCommit.set(oid, [...(byCommit.get(oid) ?? []), tag]);
    }

    // Breadth-first walk from HEAD through all parents: the first tagged commit is the nearest one
    const head = await git.resolveRef({ fs, dir: gitdir, ref: 'HEAD' });
    const seen = new Set<string>([head]);
    let queue = [head];
    for (let depth = 0; queue.length && depth < 100000; depth++) {
      const next: string[] = [];
      for (const oid of queue) {
        const hit = byCommit.get(oid);
        if (hit) return hit.sort().at(-1)!;
        const { commit } = await git.readCommit({ fs, dir: gitdir, oid });
        for (const p of commit.parent) if (!seen.has(p)) { seen.add(p); next.push(p); }
      }
      queue = next;
    }
  } catch {
    // not a repository, shallow clone, unreadable objects: no version
  }
  return '';
}

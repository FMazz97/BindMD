// Latest Git tag reachable from HEAD (like "git describe --tags --abbrev=0") and who made it, read with
// isomorphic-git so that Git does not need to be installed. Empty when the folder is not in a repository or has no
// tags.
import * as fs from 'node:fs';
import git from 'isomorphic-git';

interface NearestTag {
  gitdir: string;
  tag: string;
  /** Author of the tag: the tagger of an annotated tag, else the author of its commit */
  author: string;
  /** Commit the tag points to */
  commit: string;
  /** The author is the tagger of an annotated tag (false: the author of the commit) */
  tagger: boolean;
  /** When the tag was made: the tagger's time of an annotated tag, else the commit's (seconds since 1970) */
  time: number;
}

async function nearestTag(dir: string): Promise<NearestTag | null> {
  try {
    const gitdir = await git.findRoot({ fs, filepath: dir });
    const tags = await git.listTags({ fs, dir: gitdir });
    if (!tags.length) return null;

    // tag -> commit (annotated tags are peeled), with the tagger of annotated tags
    const byCommit = new Map<string, { tag: string; tagger: string; time: number }[]>();
    for (const tag of tags) {
      let oid = await git.resolveRef({ fs, dir: gitdir, ref: `refs/tags/${tag}` });
      let tagger = '';
      let time = 0;
      for (let i = 0; i < 5; i++) {
        const obj = await git.readObject({ fs, dir: gitdir, oid });
        if (obj.type !== 'tag') break;
        const t = obj.object as { object: string; tagger?: { name?: string; timestamp?: number } };
        if (!tagger) tagger = t.tagger?.name?.trim() ?? '';
        if (!time) time = t.tagger?.timestamp ?? 0;
        oid = t.object;
      }
      byCommit.set(oid, [...(byCommit.get(oid) ?? []), { tag, tagger, time }]);
    }

    // Breadth-first walk from HEAD through all parents: the first tagged commit is the nearest one
    const head = await git.resolveRef({ fs, dir: gitdir, ref: 'HEAD' });
    const seen = new Set<string>([head]);
    let queue = [head];
    for (let depth = 0; queue.length && depth < 100000; depth++) {
      const next: string[] = [];
      for (const oid of queue) {
        const { commit } = await git.readCommit({ fs, dir: gitdir, oid });
        const hit = byCommit.get(oid);
        if (hit) {
          const last = hit.sort((a, b) => (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0)).at(-1)!;
          return {
            gitdir, tag: last.tag, author: last.tagger || commit.author.name.trim(), commit: oid, tagger: !!last.tagger,
            time: last.time || commit.committer.timestamp,
          };
        }
        for (const p of commit.parent) if (!seen.has(p)) { seen.add(p); next.push(p); }
      }
      queue = next;
    }
  } catch {
    // not a repository, shallow clone, unreadable objects: nothing
  }
  return null;
}

export async function latestGitTag(dir: string): Promise<string> {
  return (await nearestTag(dir))?.tag ?? '';
}

/** The latest Git tag and whether its author is the tagger (annotated tag) or the author of its commit; null without tags. */
export async function latestTagInfo(dir: string): Promise<{ tag: string; tagger: boolean } | null> {
  const found = await nearestTag(dir);
  return found ? { tag: found.tag, tagger: found.tagger } : null;
}

/** Day as YYYY-MM-DD (local time): the dates of the cover and of {date} */
export function dayText(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Day of the latest Git tag (annotated: when it was made; else the date of its commit), YYYY-MM-DD; '' without tags. */
export async function latestTagDate(dir: string): Promise<string> {
  const found = await nearestTag(dir);
  return found ? dayText(new Date(found.time * 1000)) : '';
}

/** The history up to a commit never changes: its authors are read once */
const authorsCache = new Map<string, string>();

/**
 * Author of the latest Git tag (tagger of an annotated tag, else author of its commit). With `all`: every author of
 * the commits from that tag back to the first one, in alphabetical order, joined with "; ". '' without tags.
 */
export async function latestTagAuthors(dir: string, all = false): Promise<string> {
  const found = await nearestTag(dir);
  if (!found) return '';
  if (!all) return found.author;
  const key = [found.gitdir, found.commit, found.author].join('|');
  const cached = authorsCache.get(key);
  if (cached !== undefined) return cached;
  const names = new Set<string>();
  if (found.author) names.add(found.author);
  try {
    const seen = new Set<string>([found.commit]);
    let queue = [found.commit];
    while (queue.length && seen.size < 200000) {
      const next: string[] = [];
      for (const oid of queue) {
        const { commit } = await git.readCommit({ fs, dir: found.gitdir, oid });
        const name = commit.author.name.trim();
        if (name) names.add(name);
        for (const p of commit.parent) if (!seen.has(p)) { seen.add(p); next.push(p); }
      }
      queue = next;
    }
  } catch {
    // shallow clone: the authors read so far
  }
  const out = [...names].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })).join('; ');
  authorsCache.set(key, out);
  return out;
}

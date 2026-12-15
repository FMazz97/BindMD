// Three-way merge of a text changed in the editor and, at the same time, on disk by another program: what the two
// sides changed is taken from each, comparing both with the text as BindMD last read or saved it (the base). Lines
// changed on both sides in different ways are a conflict: both versions are written, between markers, as Git does:
//
//   <<<<<<< My changes
//   …the editor's lines
//   =======
//   …the lines on disk
//   >>>>>>> Version on disk
import { commonLines } from './formatting';

export interface MergeResult { text: string; conflicts: number }

/** Lines that start, divide and end a conflict */
export const CONFLICT_START = /^<{7}(?: |$)/;
export const CONFLICT_MIDDLE = /^={7}$/;
export const CONFLICT_END = /^>{7}(?: |$)/;

const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** `labels`: names written after the start and end markers (the editor's side, the disk's side) */
export function merge3(base: string, mine: string, theirs: string, labels: [string, string]): MergeResult {
  if (mine === theirs) return { text: mine, conflicts: 0 };
  if (mine === base) return { text: theirs, conflicts: 0 };
  if (theirs === base) return { text: mine, conflicts: 0 };
  const B = base.split('\n'), M = mine.split('\n'), T = theirs.split('\n');
  const pm = commonLines(B, M), pt = commonLines(B, T);
  const toM = new Int32Array(B.length).fill(-1), toT = new Int32Array(B.length).fill(-1);
  if (pm) for (const [b, m] of pm) toM[b] = m;
  if (pt) for (const [b, t] of pt) toT[b] = t;
  const out: string[] = [];
  let conflicts = 0;
  // the part between two lines that both sides kept
  const chunk = (b0: number, b1: number, m0: number, m1: number, t0: number, t1: number) => {
    const b = B.slice(b0, b1), m = M.slice(m0, m1), t = T.slice(t0, t1);
    if (same(m, b)) out.push(...t);
    else if (same(t, b) || same(m, t)) out.push(...m);
    else {
      conflicts++;
      out.push(`<<<<<<< ${labels[0]}`, ...m, '=======', ...t, `>>>>>>> ${labels[1]}`);
    }
  };
  let b = 0, m = 0, t = 0;
  for (let i = 0; i < B.length; i++) {
    if (toM[i] < 0 || toT[i] < 0) continue;
    chunk(b, i, m, toM[i], t, toT[i]);
    out.push(B[i]);
    b = i + 1; m = toM[i] + 1; t = toT[i] + 1;
  }
  chunk(b, B.length, m, M.length, t, T.length);
  return { text: out.join('\n'), conflicts };
}

/** Number of conflicts still marked in a text */
export function countConflicts(text: string): number {
  let n = 0;
  for (const line of text.split('\n')) if (CONFLICT_START.test(line)) n++;
  return n;
}

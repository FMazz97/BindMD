// Conflict markers left in a text (<<<<<<< … ======= … >>>>>>>): written by BindMD when it merges the editor's
// changes with those of another program, or by Git. Until they are solved both versions would end in the PDF.
import type { Warning } from '../types.js';

const START = /^<{7}(?: |$)/;

/** One warning (an error) for each conflict still marked in the text, on its first line */
export function checkConflicts(text: string, file: string | undefined): Warning[] {
  const out: Warning[] = [];
  text.replace(/\r\n/g, '\n').split('\n').forEach((line, i) => {
    if (START.test(line)) {
      out.push({ source: 'lint', severity: 'error', file, line: i + 1, code: 'mergeConflict', args: [],
        message: 'conflict to solve: both versions are in the text, between <<<<<<< and >>>>>>>' });
    }
  });
  return out;
}

/** Number of conflicts still marked in a text */
export const countConflictMarkers = (text: string): number => checkConflicts(text, undefined).length;

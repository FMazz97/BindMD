// Synchronized scrolling between editor and preview. The headings are the fixed points: each editor heading is
// paired with the preview heading with the same text (in order, skipping the ones removed by excluded zones);
// between two pairs the position is interpolated linearly.
import { ensureSyntaxTree } from '@codemirror/language';
import type { EditorView } from '@codemirror/view';

export interface PreviewHeading { text: string; top: number }
export interface Anchor { editor: number; preview: number }

/** Letters and digits only, lowercase: the same for "## **Intro** `x`" in the editor and "Intro x" in the preview. */
export const normalize = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '');

/** Headings of the editor document: position and text without the Markdown marks. */
export function editorHeadings(view: EditorView): { pos: number; text: string }[] {
  const state = view.state;
  const tree = ensureSyntaxTree(state, state.doc.length, 200);
  if (!tree) return [];
  const out: { pos: number; text: string }[] = [];
  tree.iterate({
    enter: (n) => {
      if (/^(ATX|Setext)Heading\d$/.test(n.name)) {
        let text = state.sliceDoc(n.from, n.to);
        text = n.name.startsWith('ATX') ? text.replace(/^#+\s*|\s+#+\s*$/g, '') : text.split('\n')[0];
        out.push({ pos: n.from, text });
        return false;
      }
      // headings never sit inside these
      if (n.name === 'FencedCode' || n.name === 'CodeBlock' || n.name === 'HTMLBlock' || n.name === 'CommentBlock') return false;
      return undefined;
    },
  });
  return out;
}

/** Pairs of positions (editor px, preview px) in increasing order, including the start and the end. */
export function anchors(view: EditorView, preview: PreviewHeading[], previewHeight: number): Anchor[] {
  const list: Anchor[] = [{ editor: 0, preview: 0 }];
  const heads = editorHeadings(view);
  const norm = preview.map((h) => normalize(h.text));
  let j = 0;
  for (const h of heads) {
    const key = normalize(h.text);
    if (!key) continue;
    // look a few headings ahead: the preview may lack some (excluded zones)
    for (let k = j; k < Math.min(norm.length, j + 8); k++) {
      if (norm[k] === key) {
        const editor = view.lineBlockAt(h.pos).top;
        const last = list[list.length - 1];
        if (editor > last.editor && preview[k].top > last.preview) list.push({ editor, preview: preview[k].top });
        j = k + 1;
        break;
      }
    }
  }
  const editorEnd = view.contentHeight;
  const last = list[list.length - 1];
  if (editorEnd > last.editor && previewHeight > last.preview) list.push({ editor: editorEnd, preview: previewHeight });
  return list;
}

/** Interpolates `y` from one side of the pairs to the other. */
export function mapPosition(list: Anchor[], y: number, from: 'editor' | 'preview'): number {
  const to = from === 'editor' ? 'preview' : 'editor';
  if (list.length < 2) return y;
  for (let i = 1; i < list.length; i++) {
    const a = list[i - 1];
    const b = list[i];
    if (y <= b[from] || i === list.length - 1) {
      const span = b[from] - a[from];
      const f = span > 0 ? Math.min(1, Math.max(0, (y - a[from]) / span)) : 0;
      return a[to] + f * (b[to] - a[to]);
    }
  }
  return y;
}

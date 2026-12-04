// PDF bookmarks (outline) built from the headings: each entry opens the page at the height of its heading.
import { PDFDocument, PDFHexString, PDFName, PDFNull, PDFNumber, type PDFDict, type PDFRef } from 'pdf-lib';

export interface OutlineItem {
  level: number;   // 1 = h1
  title: string;
  page: number;    // 1-based
  /** Distance of the heading from the bottom of the page, in PDF points (null = top of the page) */
  y: number | null;
}

interface Node { item: OutlineItem; children: Node[]; ref?: PDFRef }

function tree(items: OutlineItem[]): Node[] {
  const roots: Node[] = [];
  const stack: Node[] = [];
  for (const item of items) {
    const node: Node = { item, children: [] };
    while (stack.length && stack[stack.length - 1].item.level >= item.level) stack.pop();
    (stack.length ? stack[stack.length - 1].children : roots).push(node);
    stack.push(node);
  }
  return roots;
}

/** Visible descendants count (top-level entries open, deeper levels closed). */
const countAll = (nodes: Node[]): number => nodes.reduce((n, x) => n + 1 + countAll(x.children), 0);

export function addOutline(doc: PDFDocument, items: OutlineItem[]): void {
  const valid = items.filter((i) => i.page >= 1 && i.page <= doc.getPageCount() && i.title.trim());
  if (!valid.length) return;
  const ctx = doc.context;
  const pages = doc.getPages();
  const roots = tree(valid);
  const rootRef = ctx.nextRef();

  const build = (nodes: Node[], parentRef: PDFRef, depth: number) => {
    nodes.forEach((n) => { n.ref = ctx.nextRef(); });
    nodes.forEach((n, i) => {
      const page = pages[n.item.page - 1];
      const top = n.item.y === null ? page.getHeight() : Math.min(page.getHeight(), n.item.y + 14);
      const dict: Record<string, unknown> = {
        Title: PDFHexString.fromText(n.item.title),
        Parent: parentRef,
        Dest: ctx.obj([page.ref, PDFName.of('XYZ'), PDFNull, PDFNumber.of(top), PDFNull]),
      };
      if (i > 0) dict.Prev = nodes[i - 1].ref;
      if (i < nodes.length - 1) dict.Next = nodes[i + 1].ref;
      if (n.children.length) {
        build(n.children, n.ref!, depth + 1);
        dict.First = n.children[0].ref;
        dict.Last = n.children[n.children.length - 1].ref;
        // positive count = open: only the first level is expanded
        const c = countAll(n.children);
        dict.Count = PDFNumber.of(depth === 0 ? c : -c);
      }
      ctx.assign(n.ref!, ctx.obj(dict as never) as unknown as PDFDict);
    });
  };
  build(roots, rootRef, 0);

  ctx.assign(rootRef, ctx.obj({
    Type: 'Outlines',
    First: roots[0].ref!,
    Last: roots[roots.length - 1].ref!,
    Count: PDFNumber.of(roots.length + roots.reduce((n, r) => n + countAll(r.children), 0)),
  }) as PDFDict);
  doc.catalog.set(PDFName.of('Outlines'), rootRef);
  doc.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));
}

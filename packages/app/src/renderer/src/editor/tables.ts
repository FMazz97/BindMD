// Tables in the editor: the "Table" button, placeholders in the empty cells (shown only while a cell is empty, the
// first character typed replaces them), a new column with a space after the last "|" of the header row, a new row
// with Enter at the end of a row (Enter on an empty row leaves the table).
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { EditorSelection, Prec, RangeSetBuilder, type EditorState, type Extension, type Line } from '@codemirror/state';
import { Decoration, EditorView, keymap, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from '@codemirror/view';

/** Positions (in the line) of the "|" that separate the cells: not escaped, not inside `code`. */
export function pipesOf(text: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\\') { i++; continue; }
    if (ch === '`') {
      const run = /^`+/.exec(text.slice(i))![0];
      const close = text.indexOf(run, i + run.length);
      if (close >= 0) { i = close + run.length - 1; continue; }
      i += run.length - 1;
      continue;
    }
    if (ch === '|') out.push(i);
  }
  return out;
}

interface TableLines { header: Line; delimiter: Line; rows: Line[] }

/** The table that holds a position, by its lines; null outside tables. */
function tableAt(state: EditorState, pos: number): TableLines | null {
  const tree = ensureSyntaxTree(state, pos, 100) ?? syntaxTree(state);
  for (let n: ReturnType<typeof tree.resolveInner> | null = tree.resolveInner(pos, -1); n; n = n.parent) {
    if (n.name !== 'Table') continue;
    const header = state.doc.lineAt(n.from);
    if (header.number >= state.doc.lines) return null;
    const delimiter = state.doc.line(header.number + 1);
    const last = state.doc.lineAt(Math.max(n.from, n.to - 1));
    const rows: Line[] = [];
    for (let i = delimiter.number + 1; i <= last.number; i++) rows.push(state.doc.line(i));
    return { header, delimiter, rows };
  }
  return null;
}

const cellCount = (text: string) => {
  const p = pipesOf(text);
  const t = text.trim();
  // leading and trailing pipes are optional in GFM
  return Math.max(1, p.length + 1 - (t.startsWith('|') ? 1 : 0) - (t.endsWith('|') ? 1 : 0));
};

const emptyRow = (cols: number) => '|' + ' |'.repeat(cols);

/** "Table" button: a table with two columns, a header and one row, the cursor in the first title. */
export function insertTable(view: EditorView, cols = 2): boolean {
  const { state } = view;
  const line = state.doc.lineAt(state.selection.main.head);
  const blank = (n: number) => n < 1 || n > state.doc.lines || !state.doc.line(n).text.trim();
  // on an empty line the table takes it; otherwise it goes after the line, with a blank line between
  const onEmpty = !line.text.trim();
  const at = onEmpty ? line.from : line.to;
  const lead = onEmpty ? (blank(line.number - 1) ? '' : '\n') : '\n\n';
  // at the end of the file the final newline stays
  const tail = line.number === state.doc.lines || !blank(line.number + 1) ? '\n' : '';
  const table = [emptyRow(cols), '|' + ' :--- |'.repeat(cols), emptyRow(cols)].join('\n');
  const insert = lead + table + tail;
  const cursor = at + lead.length + 2;   // after "| " of the first title
  view.dispatch({
    changes: { from: at, to: onEmpty ? line.to : at, insert },
    selection: EditorSelection.cursor(cursor),
    scrollIntoView: true,
    userEvent: 'input',
  });
  return true;
}

/** Placeholder of an empty cell: grey text that takes no room in the document. */
class CellPlaceholder extends WidgetType {
  constructor(readonly text: string) { super(); }
  eq(other: CellPlaceholder) { return other.text === this.text; }
  toDOM() {
    const s = document.createElement('span');
    s.className = 'cm-cell-placeholder';
    s.textContent = this.text;
    return s;
  }
  ignoreEvent() { return false; }
}

const placeholders = ViewPlugin.fromClass(class {
  decorations: DecorationSet;
  constructor(view: EditorView) { this.decorations = this.build(view); }
  update(u: ViewUpdate) { if (u.docChanged || u.viewportChanged) this.decorations = this.build(u.view); }
  build(view: EditorView): DecorationSet {
    const b = new RangeSetBuilder<Decoration>();
    const { state } = view;
    const seen = new Set<number>();
    for (const { from, to } of view.visibleRanges) {
      syntaxTree(state).iterate({
        from, to,
        enter: (n) => {
          if (n.name !== 'Table') return;
          if (seen.has(n.from)) return false;
          seen.add(n.from);
          const header = state.doc.lineAt(n.from).number;
          const last = state.doc.lineAt(Math.max(n.from, n.to - 1)).number;
          for (let i = header; i <= last; i++) {
            if (i === header + 1) continue;   // delimiter row
            const line = state.doc.line(i);
            const pipes = pipesOf(line.text);
            for (let k = 0; k + 1 < pipes.length; k++) {
              const inner = line.text.slice(pipes[k] + 1, pipes[k + 1]);
              if (inner.trim()) continue;
              const text = i === header ? state.phrase('Title $', k + 1) : state.phrase('Text');
              const at = line.from + pipes[k] + 1 + Math.min(1, inner.length);
              b.add(at, at, Decoration.widget({ widget: new CellPlaceholder(text), side: 1 }));
            }
          }
          return false;
        },
      });
    }
    return b.finish();
  }
}, { decorations: (v) => v.decorations });

/** Typing in an empty cell: the text gets a space on both sides ("| A |"), as markdownlint wants. */
const typeInEmptyCell = EditorView.inputHandler.of((view, from, to, text) => {
  if (from !== to || text === ' ' || text.includes('\n') || view.state.selection.ranges.length > 1) return false;
  const line = view.state.doc.lineAt(from);
  if (!tableAt(view.state, from)) return false;
  const col = from - line.from;
  const pipes = pipesOf(line.text);
  for (let k = 0; k + 1 < pipes.length; k++) {
    if (col <= pipes[k] || col > pipes[k + 1]) continue;
    const inner = line.text.slice(pipes[k] + 1, pipes[k + 1]);
    if (inner.trim()) return false;
    const a = line.from + pipes[k] + 1;
    view.dispatch({
      changes: { from: a, to: line.from + pipes[k + 1], insert: ` ${text} ` },
      selection: EditorSelection.cursor(a + 1 + text.length),
      userEvent: 'input.type',
    });
    return true;
  }
  return false;
});

/** Space after the last "|" of the header row: a new column in every row. */
const spaceAddsColumn = EditorView.inputHandler.of((view, from, to, text) => {
  if (text !== ' ' || from !== to || view.state.selection.ranges.length > 1) return false;
  const t = tableAt(view.state, from);
  if (!t) return false;
  const { header, delimiter, rows } = t;
  if (from !== header.to || !header.text.trimEnd().endsWith('|') || header.text !== header.text.trimEnd()) return false;
  view.dispatch({
    changes: [
      { from: header.to, insert: ' |' },
      { from: delimiter.to, insert: delimiter.text.trimEnd().endsWith('|') ? ' :--- |' : ' | :---' },
      ...rows.filter((r) => r.text.trimEnd().endsWith('|')).map((r) => ({ from: r.to, insert: ' |' })),
    ],
    selection: EditorSelection.cursor(header.to + 1),
    userEvent: 'input.type',
  });
  return true;
});

/** Enter in a row: a new empty row under it (under the delimiter row for the header); on an empty row
 *  it leaves the table instead. */
function enterInTable(view: EditorView): boolean {
  const { state } = view;
  const sel = state.selection.main;
  if (!sel.empty || state.selection.ranges.length > 1) return false;
  const t = tableAt(state, sel.head);
  if (!t) return false;
  const line = state.doc.lineAt(sel.head);
  // anywhere in a row (a line break would cut the table); not on the delimiter row
  if (line.number === t.delimiter.number) return false;
  const cols = cellCount(t.header.text);
  // an empty row that is not the first one: Enter there leaves the table (as an empty list item does)
  const isEmptyRow = line.number > t.delimiter.number + 1 && pipesOf(line.text).length >= 2
    && line.text.replace(/[|\s]/g, '') === '';
  if (isEmptyRow) {
    // leave the table: the empty row becomes a blank line
    view.dispatch({ changes: { from: line.from, to: line.to, insert: '' }, selection: EditorSelection.cursor(line.from), userEvent: 'input' });
    return true;
  }
  const after = line.number === t.header.number ? t.delimiter : line;
  const row = emptyRow(cols);
  view.dispatch({
    changes: { from: after.to, insert: '\n' + row },
    selection: EditorSelection.cursor(after.to + 1 + 2),
    scrollIntoView: true,
    userEvent: 'input',
  });
  return true;
}

export type ColumnAlign = 'none' | 'left' | 'center' | 'right';

/** Delimiter of each alignment: "---", ":---", ":---:", "---:" */
export const ALIGN_MARKS: Record<ColumnAlign, string> = { none: '---', left: ':---', center: ':---:', right: '---:' };

/** Column of the cursor in its table (0 = first), with the table; null outside tables. */
export function columnAt(state: EditorState): { table: TableLines; col: number } | null {
  const pos = state.selection.main.head;
  const table = tableAt(state, pos);
  if (!table) return null;
  const line = state.doc.lineAt(pos);
  const before = pipesOf(line.text).filter((p) => p < pos - line.from).length;
  const col = before - (line.text.trimStart().startsWith('|') ? 1 : 0);
  return { table, col: Math.max(0, Math.min(col, cellCount(table.delimiter.text) - 1)) };
}

/**
 * Table menu: aligns the column of the cursor, changing its cell of the delimiter row ("---" none, ":---" left,
 * ":---:" centre, "---:" right). The dashes keep their number, at least the three of the mark.
 */
export function alignColumn(view: EditorView, align: ColumnAlign): boolean {
  const at = columnAt(view.state);
  if (!at) return false;
  const d = at.table.delimiter;
  const text = d.text;
  const pipes = pipesOf(text);
  // the cells of the delimiter row, leading and trailing pipes optional
  const bounds = [text.trimStart().startsWith('|') ? [] : [-1], pipes, text.trimEnd().endsWith('|') ? [] : [text.length]].flat();
  const from = bounds[at.col] + 1;
  const to = bounds[at.col + 1];
  if (to === undefined || to < from) return false;
  const cell = text.slice(from, to);
  const core = cell.trim();
  const lead = cell.slice(0, cell.length - cell.trimStart().length);
  const tail = cell.slice(cell.trimEnd().length);
  const mark = ALIGN_MARKS[align];
  const dashes = Math.max(core.replace(/[^-]/g, '').length, mark.replace(/[^-]/g, '').length);
  const next = (mark.startsWith(':') ? ':' : '') + '-'.repeat(dashes) + (mark.endsWith(':') ? ':' : '');
  if (next === core) { view.focus(); return true; }
  view.dispatch({ changes: { from: d.from + from + lead.length, to: d.from + to - tail.length, insert: next }, userEvent: 'input.format' });
  view.focus();
  return true;
}

/** Cells of a row: content range (in the document) between two pipes. */
function cellsOf(line: Line): { from: number; to: number }[] {
  const pipes = pipesOf(line.text);
  const out: { from: number; to: number }[] = [];
  for (let k = 0; k + 1 < pipes.length; k++) out.push({ from: line.from + pipes[k] + 1, to: line.from + pipes[k + 1] });
  return out;
}

/** Selects the text of a cell (typing replaces it), or puts the cursor in it when it is empty. */
function selectCell(view: EditorView, cell: { from: number; to: number }) {
  const text = view.state.sliceDoc(cell.from, cell.to);
  const lead = text.length - text.trimStart().length;
  const content = text.trim();
  const sel = content
    ? EditorSelection.range(cell.from + lead, cell.from + lead + content.length)
    : EditorSelection.cursor(cell.from + Math.min(1, text.length));
  view.dispatch({ selection: sel, scrollIntoView: true, userEvent: 'select' });
}

/** Tab / Shift+Tab in a table: next / previous cell, across the rows and skipping the delimiter row; Tab in the last
 *  cell adds a row. Tables are not indented, so Tab has nothing else to do there. */
export function moveCell(dir: 1 | -1) {
  return (view: EditorView): boolean => {
    const { state } = view;
    if (state.selection.ranges.length > 1) return false;
    const head = state.selection.main.head;
    const t = tableAt(state, head);
    if (!t) return false;
    const lines = [t.header, ...t.rows];
    const line = state.doc.lineAt(head);
    let r = lines.findIndex((l) => l.number === line.number);
    let k: number;
    if (r < 0) { r = 0; k = dir > 0 ? -1 : 0; }   // on the delimiter row: as after the header
    else {
      const cells = cellsOf(lines[r]);
      k = cells.findIndex((c) => head >= c.from && head <= c.to);
      if (k < 0) k = head <= (cells[0]?.from ?? line.from) ? (dir > 0 ? -1 : 0) : cells.length;
    }
    if (line.number === t.delimiter.number && dir < 0) { const c = cellsOf(t.header); if (c.length) selectCell(view, c[c.length - 1]); return true; }
    if (line.number === t.delimiter.number && dir > 0) {
      if (!t.rows.length) return true;
      r = 1; k = -1;
    }
    let cells = cellsOf(lines[r]);
    k += dir;
    while (k < 0 || k >= cells.length) {
      r += dir;
      if (r < 0) return true;                    // before the first title: stay
      if (r >= lines.length) {
        // after the last cell: a new row
        const last = lines[lines.length - 1];
        const row = emptyRow(cellCount(t.header.text));
        view.dispatch({ changes: { from: last.to, insert: '\n' + row }, selection: EditorSelection.cursor(last.to + 3), scrollIntoView: true, userEvent: 'input' });
        return true;
      }
      cells = cellsOf(lines[r]);
      k = dir > 0 ? 0 : cells.length - 1;
    }
    selectCell(view, cells[k]);
    return true;
  };
}

export const tableEditing: Extension = [
  placeholders,
  typeInEmptyCell,
  spaceAddsColumn,
  Prec.high(keymap.of([
    { key: 'Enter', run: enterInTable },
    { key: 'Tab', run: moveCell(1) },
    { key: 'Shift-Tab', run: moveCell(-1) },
  ])),
];

// Formatting commands of the editor: toolbar buttons, shortcuts, wrapping a selection while typing, task boxes
// clicked in the preview, and applying the result of the automatic formatting (Alt+Shift+F).
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { insertNewlineAndIndent } from '@codemirror/commands';
import { insertNewlineContinueMarkup } from '@codemirror/lang-markdown';
import { ChangeSet, EditorSelection, EditorState, MapMode, type ChangeSpec, type Extension, type StateCommand, type Transaction, type TransactionSpec } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { markerComment, type LintMarkers } from './lint';

// ---------- Inline marks: **bold**, _italic_, `code` ----------

/** Wraps every selection in `mark` (or removes it when already there); an empty selection gets the pair, cursor inside. */
export function toggleInline(view: EditorView, mark: string): boolean {
  const { state } = view;
  const n = mark.length;
  const tr = state.changeByRange((r) => {
    const text = state.sliceDoc(r.from, r.to);
    if (!r.empty && text.length >= 2 * n && text.startsWith(mark) && text.endsWith(mark)) {
      return {
        changes: [{ from: r.from, to: r.from + n }, { from: r.to - n, to: r.to }],
        range: EditorSelection.range(r.from, r.to - 2 * n),
      };
    }
    if (state.sliceDoc(r.from - n, r.from) === mark && state.sliceDoc(r.to, r.to + n) === mark) {
      return {
        changes: [{ from: r.from - n, to: r.from }, { from: r.to, to: r.to + n }],
        range: EditorSelection.range(r.from - n, r.to - n),
      };
    }
    return {
      changes: [{ from: r.from, insert: mark }, { from: r.to, insert: mark }],
      range: EditorSelection.range(r.from + n, r.to + n),
    };
  });
  view.dispatch(state.update(tr, { scrollIntoView: true, userEvent: 'input.format' }));
  view.focus();
  return true;
}

/** Characters that wrap a non-empty selection instead of replacing it */
const WRAP: Record<string, [string, string]> = {
  '*': ['*', '*'], _: ['_', '_'], '`': ['`', '`'], '[': ['[', ']'], '(': ['(', ')'], '{': ['{', '}'], '"': ['"', '"'], "'": ["'", "'"],
  '~': ['~', '~'], '<': ['<', '>'],
};

/**
 * Characters that write their closing one after the cursor in Markdown (CodeMirror's closeBrackets). The quotes (" ' `)
 * only do it where a quote can open: not right after a letter or a digit, so the apostrophe of "l'anno" or "po'" stays
 * alone; after a space, at the start of a line or around a selection they make a pair. Typing the closing one over it
 * steps past it; Backspace right after the opening one removes both. The emphasis marks * _ ~ have their own rules
 * (emphasisInput below).
 */
export const MD_BRACKETS = ['(', '[', '{', '"', "'", '`', '<'];

/** The quotes of MD_BRACKETS: the same character opens and closes */
const SAME = new Set(['"', "'", '`']);

/**
 * A quote typed right after the same one is written alone, unless the closing one is next (then closeBrackets steps
 * over it). closeBrackets would make a pair there, since a quote is not a letter: closing ``x`` gave one mark too many.
 * ``` makes a fence.
 */
export function quoteAfterQuote(state: EditorState, text: string): TransactionSpec | null {
  if (!SAME.has(text)) return null;
  const ok = state.selection.ranges.every((r) => r.empty && state.sliceDoc(r.from - 1, r.from) === text && state.sliceDoc(r.from, r.from + 1) !== text);
  return ok ? { ...state.replaceSelection(text), scrollIntoView: true, userEvent: 'input.type' } : null;
}

export const quoteAfterQuoteHandler: Extension = EditorView.inputHandler.of((view, _from, _to, text) => {
  const spec = quoteAfterQuote(view.state, text);
  if (!spec) return false;
  view.dispatch(spec);
  return true;
});

// ---------- Emphasis marks typed: * _ ~ ----------

/** Longest pair each mark makes while typing: *** (bold italic), ___, ~~ (strikethrough; a third ~ makes a fence) */
const EMPHASIS: Record<string, number> = { '*': 3, _: 3, '~': 2 };
/** What may come right before an opening mark: nothing, a space or an opening bracket or quote */
const OPENS_AFTER = /^$|[\s([{"'«“‘<]/u;
const WORD = /[\p{L}\p{N}]/u;

/**
 * Inside code, an HTML block or a comment the marks are plain characters. Not on the opening line of a fence: `~~|~~`
 * alone on a line already reads as a `~~~~` fence.
 */
function inCode(state: EditorState, pos: number): boolean {
  type Node = ReturnType<ReturnType<typeof syntaxTree>['resolveInner']>;
  for (let n: Node | null = syntaxTree(state).resolveInner(pos, -1); n; n = n.parent) {
    if (n.name === 'FencedCode' && state.doc.lineAt(n.from).number === state.doc.lineAt(pos).number) return false;
    // the marks of code (CodeMark, CodeInfo) are decided by their parent: inline code or fence
    if (/^(InlineCode|FencedCode|CodeBlock|CodeText|HTMLBlock)$|Comment/.test(n.name)) return true;
  }
  return false;
}

/** Marks equal to `ch` right before and right after `pos` */
function runs(state: EditorState, pos: number, ch: string): { left: number; right: number } {
  const line = state.doc.lineAt(pos);
  let left = 0, right = 0;
  while (pos - left > line.from && state.sliceDoc(pos - left - 1, pos - left) === ch) left++;
  while (pos + right < line.to && state.sliceDoc(pos + right, pos + right + 1) === ch) right++;
  return { left, right };
}

/** The cursor is inside an empty pair just opened (`*|*`, `**|**`, `~~|~~`): the length of each half, else 0 */
function emptyPair(state: EditorState, pos: number): { ch: string; n: number } | null {
  const ch = state.sliceDoc(pos - 1, pos);
  if (!(ch in EMPHASIS) || inCode(state, pos)) return null;
  const { left, right } = runs(state, pos, ch);
  if (left !== right) return null;
  return OPENS_AFTER.test(state.sliceDoc(pos - left - 1, pos - left)) ? { ch, n: left } : null;
}

/**
 * Typing an emphasis mark (* _ ~) where it can open writes the closing one after the cursor, like a bracket: `*|*`.
 * The same mark typed again in the empty pair makes it longer (`**|**`, `***|***`), and past the longest one the
 * closing half goes (`****`). After some text, the mark steps over the closing one. A space typed in an empty pair
 * removes the closing half, so `* ` stays a list item. Not after a letter or a digit (`file_name`, `2*3`), not before
 * one, and not in code or comments. A selection is wrapped by wrapOnType.
 * The tilde makes `~~|~~` at once: Pandoc strikes only `~~x~~`, and on keyboards without the key it is Alt+126, once.
 * A second ~ in the empty pair changes nothing (`~~` typed out of habit gives the same), except at the start of a
 * line, where it makes a `~~~` fence (a third one is then ignored, so typing `~~~` gives `~~~`).
 */
export function emphasisInput(state: EditorState, text: string): TransactionSpec | null {
  if (text !== ' ' && !(text in EMPHASIS)) return null;
  if (state.selection.ranges.some((r) => !r.empty)) return null;
  let own = false;
  const tr = state.changeByRange((r) => {
    const pos = r.head;
    const plain = { changes: { from: pos, insert: text }, range: EditorSelection.cursor(pos + text.length) };
    if (text === ' ') {
      const pair = emptyPair(state, pos);
      if (!pair) return plain;
      own = true;
      return { changes: { from: pos, to: pos + pair.n, insert: ' ' }, range: EditorSelection.cursor(pos + 1) };
    }
    if (inCode(state, pos)) return plain;
    const { left, right } = runs(state, pos, text);
    const before = state.sliceDoc(pos - left - 1, pos - left);
    const line = state.doc.lineAt(pos);
    const atLineStart = /^[ \t]*$/.test(state.sliceDoc(line.from, pos - left));
    if (left > 0 && left === right && OPENS_AFTER.test(before)) {
      own = true;
      if (left < EMPHASIS[text]) return { changes: { from: pos, insert: text + text }, range: EditorSelection.cursor(pos + 1) };
      if (text === '~' && !atLineStart) return { range: r };
      return { changes: { from: pos, to: pos + right, insert: text }, range: EditorSelection.cursor(pos + 1) };
    }
    // `~~~|` made from `~~|~~` at the start of a line: the third ~ of `~~~` typed out is already there
    if (text === '~' && left === 3 && right === 0 && atLineStart && pos === line.to) {
      own = true;
      return { range: r };
    }
    const prev = state.sliceDoc(pos - 1, pos);
    if (right > 0 && prev && !/\s/.test(prev) && state.sliceDoc(state.doc.lineAt(pos).from, pos).includes(text)) {
      own = true;
      return { range: EditorSelection.cursor(pos + 1) };
    }
    const next = state.sliceDoc(pos, pos + 1);
    if (right === 0 && left === 0 && OPENS_AFTER.test(prev) && !WORD.test(next)) {
      own = true;
      const half = text === '~' ? '~~' : text;
      return { changes: { from: pos, insert: half + half }, range: EditorSelection.cursor(pos + half.length) };
    }
    return plain;
  });
  return own ? { ...tr, scrollIntoView: true, userEvent: 'input.type' } : null;
}

export const emphasisHandler: Extension = EditorView.inputHandler.of((view, _from, _to, text) => {
  const spec = emphasisInput(view.state, text);
  if (!spec) return false;
  view.dispatch(spec);
  return true;
});

/**
 * Backspace in an empty pair removes one mark on each side: `**|**` becomes `*|*`, `*|*` nothing. The tilde pair
 * goes at once (`~~|~~`, made by one ~).
 */
export const emphasisBackspace: StateCommand = ({ state, dispatch }) => {
  const pairs = state.selection.ranges.map((r) => (r.empty ? emptyPair(state, r.head) : null));
  if (pairs.some((p) => !p?.n)) return false;
  dispatch(state.update(state.changeByRange((r) => {
    const p = pairs[state.selection.ranges.indexOf(r)]!;
    const n = p.ch === '~' ? p.n : 1;
    return { changes: { from: r.head - n, to: r.head + n }, range: EditorSelection.cursor(r.head - n) };
  }), { scrollIntoView: true, userEvent: 'delete.backward' }));
  return true;
};

/**
 * Enter in an empty pair first removes the closing half, so `***` or `___` alone on a line stay a thematic break;
 * then the usual Enter (list continuation included).
 */
export function emphasisEnter(view: EditorView): boolean {
  const { state } = view;
  const pairs = state.selection.ranges.map((r) => (r.empty ? emptyPair(state, r.head) : null));
  if (!pairs.some((p) => p?.n)) return false;
  view.dispatch({
    changes: state.selection.ranges.flatMap((r, i) => (pairs[i]?.n ? [{ from: r.head, to: r.head + pairs[i]!.n }] : [])),
    userEvent: 'delete.forward',
  });
  return insertNewlineContinueMarkup(view) || insertNewlineAndIndent(view);
}

/** Typing * _ ` [ ( { " ' ~ < with text selected puts the characters around it, keeping it selected. */
export const wrapOnType: Extension = EditorView.inputHandler.of((view, _from, _to, text) => {
  const pair = WRAP[text];
  const { state } = view;
  if (!pair || state.selection.ranges.some((r) => r.empty)) return false;
  const tr = state.changeByRange((r) => ({
    changes: [{ from: r.from, insert: pair[0] }, { from: r.to, insert: pair[1] }],
    range: EditorSelection.range(r.from + 1, r.to + 1),
  }));
  view.dispatch(state.update(tr, { userEvent: 'input.type' }));
  return true;
});

// ---------- Line prefixes: lists, quotes, alerts ----------

/** Lines touched by the selection (a selection ending at the start of a line does not include that line). */
function selectedLines(state: EditorState): { from: number; to: number; text: string }[] {
  const seen = new Set<number>();
  const out: { from: number; to: number; text: string }[] = [];
  for (const r of state.selection.ranges) {
    const first = state.doc.lineAt(r.from).number;
    let last = state.doc.lineAt(r.to).number;
    if (!r.empty && last > first && state.doc.line(last).from === r.to) last--;
    for (let i = first; i <= last; i++) {
      if (seen.has(i)) continue;
      seen.add(i);
      const l = state.doc.line(i);
      out.push({ from: l.from, to: l.to, text: l.text });
    }
  }
  return out.sort((a, b) => a.from - b.from);
}


/**
 * Replaces whole lines. Every cursor and selection end keeps its distance from the end of its line, so a cursor at the
 * start of a line ends up after the characters added in front of it.
 */
function replaceLines(view: EditorView, lines: { from: number; to: number; text: string }[], next: string[]): boolean {
  const changes: ChangeSpec[] = lines.map((l, i) => ({ from: l.from, to: l.to, insert: next[i] }));
  const starts: number[] = [];
  let delta = 0;
  lines.forEach((l, i) => { starts.push(l.from + delta); delta += next[i].length - l.text.length; });
  const changeSet = view.state.changes(changes);
  const move = (pos: number) => {
    const i = lines.findIndex((l) => pos >= l.from && pos <= l.to);
    if (i < 0) return changeSet.mapPos(pos);
    return starts[i] + Math.max(0, next[i].length - (lines[i].to - pos));
  };
  const selection = EditorSelection.create(
    view.state.selection.ranges.map((r) => EditorSelection.range(move(r.anchor), move(r.head))),
    view.state.selection.mainIndex,
  );
  view.dispatch({ changes: changeSet, selection, scrollIntoView: true, userEvent: 'input.format' });
  view.focus();
  return true;
}

export type ListKind = 'bullet' | 'ordered' | 'task' | 'orderedTask';

/** Start of a list item: indentation, marker (- * + or 1. 1)), task box with its state */
const ITEM_RE = /^([ \t]*)([-*+]|\d{1,9}[.)])([ \t]+)(?:\[([ xX-])\]([ \t]+|$))?/;
const kindOf = (m: RegExpExecArray): ListKind => (/\d/.test(m[2]) ? (m[4] !== undefined ? 'orderedTask' : 'ordered') : m[4] !== undefined ? 'task' : 'bullet');
const widthOf = (s: string) => { let c = 0; for (const ch of s) c = ch === '\t' ? c + 4 - (c % 4) : c + 1; return c; };
const isItem = (text: string) => ITEM_RE.test(text);

/**
 * Lines of the list the cursor is in (no selection): its items and their continuation lines, also across the blank
 * lines of a loose list. A list ends where an item at its level has another kind of marker (- * + each, 1. or 1)),
 * which in Markdown starts a new list. Null when the cursor line is not a list item.
 */
function listBlock(state: EditorState): { from: number; to: number; text: string }[] | null {
  const doc = state.doc;
  const at = doc.lineAt(state.selection.main.head).number;
  const start = ITEM_RE.exec(doc.line(at).text);
  if (!start) return null;
  const family = (m: RegExpExecArray) => (/\d/.test(m[2]) ? m[2].slice(-1) : m[2]);
  let rootIndent = widthOf(start[1]);
  let rootFamily = family(start);
  /** Whether line n belongs to the list (updating its root level when an item further out is found, going up) */
  const belongs = (n: number, up: boolean) => {
    const t = doc.line(n).text;
    const m = ITEM_RE.exec(t);
    if (!m) return /^[ \t]+\S/.test(t);
    const w = widthOf(m[1]);
    if (w > rootIndent) return true;
    if (w < rootIndent) {
      if (!up) return false;
      rootIndent = w;
      rootFamily = family(m);
      return true;
    }
    return family(m) === rootFamily;
  };
  const blank = (n: number) => !doc.line(n).text.trim();
  let first = at;
  for (let n = at - 1; n >= 1; n--) {
    if (blank(n)) continue;
    if (!belongs(n, true)) break;
    first = n;
  }
  while (first < at && !isItem(doc.line(first).text)) first++;
  let last = at;
  for (let n = at + 1; n <= doc.lines; n++) {
    if (blank(n)) continue;
    if (!belongs(n, false)) break;
    last = n;
  }
  const out: { from: number; to: number; text: string }[] = [];
  for (let n = first; n <= last; n++) { const l = doc.line(n); out.push({ from: l.from, to: l.to, text: l.text }); }
  return out;
}

/**
 * List buttons. The selected lines (or, with only the cursor in a list, the whole list) become a list of the given
 * kind: list items of any kind are converted, at every level (task boxes keep their state between the two task
 * kinds, numbers restart from 1 at each level), other lines become items. When the items are all of that kind
 * already, the markers go away (the lines keep their indentation). The sub-items and continuation lines move with the text of their item,
 * since the width of the marker changes ("- " / "1. " / "- [ ] ") and they must stay inside it.
 */
export function toggleList(view: EditorView, kind: ListKind): boolean {
  const lines = (view.state.selection.main.empty && view.state.selection.ranges.length === 1 && listBlock(view.state)) || selectedLines(view.state);
  // first pass: what the lines are, to choose between converting and removing
  let allOfKind = true;
  {
    const stack: number[] = [];
    for (const l of lines) {
      if (!l.text.trim()) continue;
      const m = ITEM_RE.exec(l.text);
      const w = widthOf(/^[ \t]*/.exec(l.text)![0]);
      while (stack.length && stack[stack.length - 1] > w) stack.pop();
      if (m) { if (kindOf(m) !== kind) allOfKind = false; stack.push(widthOf(m[1] + m[2] + m[3])); }
      else if (!stack.length) allOfKind = false;
    }
  }
  const remove = allOfKind && lines.some((l) => l.text.trim());
  const task = kind === 'task' || kind === 'orderedTask';
  const ordered = kind === 'ordered' || kind === 'orderedTask';
  // second pass: the new lines. Items in the stack: content column before and after, numbers of their sub-items
  const stack: { old: number; now: number; n: number }[] = [];
  let rootN = 0;
  const next = lines.map((l) => {
    if (!l.text.trim() && (lines.length > 1 || remove)) return l.text;
    const lead = /^[ \t]*/.exec(l.text)![0];
    const w = widthOf(lead);
    while (stack.length && stack[stack.length - 1].old > w) stack.pop();
    const top = stack[stack.length - 1];
    // inside an item: same distance from its text as before; outside: the indentation stays
    const base = top ? top.now + (w - top.old) : w;
    // removing the markers leaves every line where it was
    const indent = top && !remove ? ' '.repeat(Math.max(0, base)) : lead;
    const m = ITEM_RE.exec(l.text);
    const body = l.text.slice(m ? m[0].length : lead.length);
    if (!m && (top || remove)) return indent + body;   // continuation line, or plain line when removing
    let marker = '';
    let box = '';
    if (!remove) {
      const n = top ? ++top.n : ++rootN;
      const state = m && m[4] !== undefined ? (m[4] === 'X' ? 'x' : m[4]) : ' ';
      marker = ordered ? `${n}. ` : '- ';
      box = task ? `[${state}] ` : '';
    }
    // the text of an item starts after its marker: the task box is part of it, and sub-items line up with the box
    if (m) stack.push({ old: widthOf(m[1] + m[2] + m[3]), now: widthOf(indent) + marker.length, n: 0 });
    return indent + marker + box + body;
  });
  return replaceLines(view, lines, next);
}

/** Adds "> " to the selected lines, or removes it when they all have it. */
export function toggleQuote(view: EditorView): boolean {
  const lines = selectedLines(view.state);
  if (lines.every((l) => /^\s*>/.test(l.text))) {
    return replaceLines(view, lines, lines.map((l) => l.text.replace(/^(\s*)>\s?/, '$1')));
  }
  return replaceLines(view, lines, lines.map((l) => (l.text ? `> ${l.text}` : '>')));
}

export const ALERTS = ['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION'] as const;
export type AlertKind = (typeof ALERTS)[number];

/** Makes the selected lines a GitHub alert (> [!NOTE] ...); on an existing alert, changes its kind. */
export function insertAlert(view: EditorView, kind: AlertKind): boolean {
  const { state } = view;
  const lines = selectedLines(state);
  const first = lines[0];
  // inside an alert (its first line, or any line of the quote below it): change its kind
  for (let n = state.doc.lineAt(first.from).number; n >= 1; n--) {
    const l = state.doc.line(n);
    if (!/^\s*>/.test(l.text)) break;
    const marker = /^(\s*>\s*)\[!(\w+)\]/.exec(l.text);
    if (!marker) continue;
    const from = l.from + marker[1].length + 2;
    view.dispatch({ changes: { from, to: from + marker[2].length, insert: kind }, userEvent: 'input.format' });
    view.focus();
    return true;
  }
  const body = lines.map((l) => (l.text.replace(/^\s*>\s?/, '') ? `> ${l.text.replace(/^\s*>\s?/, '')}` : '>'));
  const empty = lines.length === 1 && !first.text.trim();
  const insert = `> [!${kind}]\n` + (empty ? '> ' : body.join('\n'));
  const to = lines[lines.length - 1].to;
  // the selection ends keep their distance from the end of the block
  const keep = (pos: number) => first.from + Math.max(0, insert.length - (to - pos));
  const r = state.selection.main;
  view.dispatch({
    changes: { from: first.from, to, insert },
    selection: empty ? { anchor: first.from + insert.length } : { anchor: keep(r.anchor), head: keep(r.head) },
    scrollIntoView: true, userEvent: 'input.format',
  });
  view.focus();
  return true;
}

/** The fenced code block around `pos`, if any. */
function fencedCodeAt(state: EditorState, pos: number) {
  for (let n: ReturnType<typeof syntaxTree>['topNode'] | null = syntaxTree(state).resolveInner(pos, -1); n; n = n.parent) {
    if (n.name === 'FencedCode') return n;
  }
  return null;
}

/**
 * Puts the selected lines in a fenced code block of the given language (empty line: an empty block, cursor inside).
 * Inside an existing block it changes the language of that block instead.
 */
export function insertCodeBlock(view: EditorView, lang: string): boolean {
  const { state } = view;
  const block = fencedCodeAt(state, state.selection.main.head);
  if (block) {
    const info = block.getChild('CodeInfo');
    const mark = block.getChild('CodeMark');
    const from = info ? info.from : mark ? mark.to : block.from;
    view.dispatch({ changes: { from, to: info ? info.to : from, insert: lang }, userEvent: 'input.format' });
    view.focus();
    return true;
  }
  const lines = selectedLines(state);
  const from = lines[0].from;
  const to = lines[lines.length - 1].to;
  const text = state.sliceDoc(from, to);
  const fence = /^\s*```/m.test(text) ? '~~~' : '```';
  const open = `${fence}${lang}\n`;
  const insert = `${open}${text}\n${fence}`;
  view.dispatch({
    changes: { from, to, insert },
    // the text stays selected inside the block; an empty block gets the cursor inside
    selection: text.trim()
      ? { anchor: from + open.length, head: from + open.length + text.length }
      : { anchor: from + open.length + text.length },
    scrollIntoView: true, userEvent: 'input.format',
  });
  view.focus();
  return true;
}

/**
 * Puts the selected lines in a collapsible section: <details>, <summary> with the title, the lines as its content
 * (blank lines around them, so Pandoc reads them as Markdown), between the markers that turn MD033 off. The title
 * stays selected: typing replaces it.
 * The PDF prints every section open (page.js openDetails).
 */
export function insertDetails(view: EditorView, title: string, body: string, markers: LintMarkers): boolean {
  const { state } = view;
  const lines = selectedLines(state);
  const from = lines[0].from;
  const to = lines[lines.length - 1].to;
  const text = state.sliceDoc(from, to);
  const blank = (n: number) => n < 1 || n > state.doc.lines || !state.doc.line(n).text.trim();
  const firstNo = state.doc.lineAt(from).number;
  const lastNo = state.doc.lineAt(to).number;
  // an HTML block goes on until a blank line: one before and one after keep the text around out of it
  const lead = blank(firstNo - 1) ? '' : '\n';
  // at the end of the file the final newline stays
  const tail = lastNo === state.doc.lines || !blank(lastNo + 1) ? '\n' : '';
  // between the markers that turn MD033 (HTML in the text) off: the STOP marker after </details>
  const head = `${lead}${markerComment(markers.start, ['MD033'])}\n<details>\n<summary>`;
  // no selection: a line of text to write over (empty, it would leave three blank lines in a row)
  const insert = `${head}${title}</summary>\n\n${text.trim() ? text : body}\n\n</details>\n${markerComment(markers.stop, ['MD033'])}${tail}`;
  view.dispatch({
    changes: { from, to, insert },
    selection: { anchor: from + head.length, head: from + head.length + title.length },
    scrollIntoView: true, userEvent: 'input.format',
  });
  view.focus();
  return true;
}

// ---------- Task boxes clicked in the preview ----------

/** "- [ ] ", "1. [x] ", "> - [-] ": task item (also "[-]", partly done: BindMD extension, see export.lua) */
const TASK_RE = /^((?:[ \t]*>)*[ \t]*)(?:[-*+]|\d+[.)])[ \t]+\[([ xX-])\](?=[ \t])/;

export interface TaskItem {
  /** Position of the state character (inside the brackets) */
  pos: number;
  state: ' ' | 'x' | '-';
  /** Index of the parent task, -1 at the top */
  parent: number;
}

const visualIndent = (s: string) => s.replace(/>/g, ' ').replace(/\t/g, '    ').length;

/**
 * Task items of the text in the order the preview shows them: lines in code blocks and in the zones excluded from the
 * PDF are left out (the preview does not show them). A task is the parent of the tasks indented under it.
 */
export function taskItems(state: EditorState, zone?: { start: string; stop: string }, parseMs = 500): TaskItem[] {
  const doc = state.doc;
  // code blocks, from the syntax tree
  const code: [number, number][] = [];
  (ensureSyntaxTree(state, doc.length, parseMs) ?? syntaxTree(state)).iterate({
    enter: (node) => {
      if (node.name === 'FencedCode' || node.name === 'CodeBlock') { code.push([node.from, node.to]); return false; }
    },
  });
  const inCode = (pos: number) => code.some(([a, b]) => pos >= a && pos < b);
  const items: TaskItem[] = [];
  const open: { indent: number; index: number }[] = [];   // tasks whose sub-items may follow
  let hidden = false;
  for (let i = 1; i <= doc.lines; i++) {
    const line = doc.line(i);
    const text = line.text;
    if (zone?.start && zone.stop) {
      if (text.includes(zone.start)) hidden = true;
      if (hidden) { if (text.includes(zone.stop)) hidden = false; continue; }
    }
    if (!text.trim() || inCode(line.from)) continue;
    const m = TASK_RE.exec(text);
    const indent = visualIndent(m ? m[1] : /^[ \t>]*/.exec(text)![0]);
    // a line indented no more than an open task ends it (its sub-items are over)
    while (open.length && open[open.length - 1].indent >= indent) open.pop();
    if (!m) continue;
    const state = (m[2] === 'X' ? 'x' : m[2]) as TaskItem['state'];
    items.push({ pos: line.from + m[0].length - 2, state, parent: open.length ? open[open.length - 1].index : -1 });
    open.push({ indent, index: items.length - 1 });
  }
  return items;
}

/**
 * Ticks or unticks the n-th task box (as counted by the preview). Its sub-items follow it; the tasks above it become
 * [x] when all their sub-items are done, [ ] when none is, [-] otherwise.
 */
export function toggleTask(view: EditorView, index: number, checked: boolean, zone?: { start: string; stop: string }): boolean {
  const items = taskItems(view.state, zone);
  const target = items[index];
  if (!target) return false;
  const next = items.map((t) => t.state);
  const value = checked ? 'x' : ' ';
  const isUnder = (i: number, top: number) => { for (let p = items[i].parent; p >= 0; p = items[p].parent) if (p === top) return true; return false; };
  next[index] = value;
  items.forEach((_, i) => { if (isUnder(i, index)) next[i] = value; });
  for (let p = target.parent; p >= 0; p = items[p].parent) {
    const kids = items.map((t, i) => (t.parent === p ? next[i] : null)).filter((s): s is TaskItem['state'] => s !== null);
    next[p] = fromKids(kids);
  }
  const changes: ChangeSpec[] = items
    .map((t, i) => (next[i] !== t.state ? { from: t.pos, to: t.pos + 1, insert: next[i] } : null))
    .filter((c): c is { from: number; to: number; insert: TaskItem['state'] } => c !== null);
  if (changes.length) view.dispatch({ changes, userEvent: 'input.format' });
  return true;
}

/** State of a parent task from those of its sub-items: done when all are, not done when none is, partly otherwise */
const fromKids = (kids: TaskItem['state'][]): TaskItem['state'] =>
  kids.every((s) => s === 'x') ? 'x' : kids.every((s) => s === ' ') ? ' ' : '-';

/** The change touches a task line (before or after it) */
function touchesTask(tr: Transaction): boolean {
  let hit = false;
  const scan = (doc: EditorState['doc'], from: number, to: number) => {
    for (let n = doc.lineAt(from).number, last = doc.lineAt(to).number; n <= last && !hit; n++) if (TASK_RE.test(doc.line(n).text)) hit = true;
  };
  tr.changes.iterChangedRanges((fa, ta, fb, tb) => {
    if (hit) return;
    scan(tr.startState.doc, fa, ta);
    scan(tr.state.doc, fb, tb);
  });
  return hit;
}

/**
 * Task states to change after an edit in the editor: the tasks above an item that was added, removed, ticked by hand
 * or moved under another task (Enter, Tab, Shift+Tab, paste, deleting lines) take again the state of their sub-items,
 * like after a click in the preview: a done task that gets a new task to do under it becomes [-]. Tasks the edit
 * itself wrote or changed keep what was written; a task left without sub-items keeps its state.
 */
export function taskParentChanges(tr: Transaction): ChangeSpec[] {
  if (!tr.docChanged || !touchesTask(tr)) return [];
  const before = taskItems(tr.startState, undefined, 20);
  const after = taskItems(tr.state, undefined, 20);
  const byPos = new Map(after.map((t, i) => [t.pos, i]));
  const toNew = before.map((t) => {
    const p = tr.changes.mapPos(t.pos, 1, MapMode.TrackDel);
    return p === null ? -1 : byPos.get(p) ?? -1;
  });
  const fromOld = after.map(() => -1);
  toNew.forEach((j, i) => { if (j >= 0) fromOld[j] = i; });
  const changed = after.map((t, j) => {
    const i = fromOld[j];
    if (i < 0 || before[i].state !== t.state) return true;
    const oldParent = before[i].parent < 0 ? -1 : toNew[before[i].parent];
    return oldParent !== t.parent;
  });
  const redo = new Set<number>();
  const upNew = (j: number) => { for (let p = after[j].parent; p >= 0; p = after[p].parent) redo.add(p); };
  const upOld = (i: number) => { for (let p = before[i].parent; p >= 0; p = before[p].parent) if (toNew[p] >= 0) redo.add(toNew[p]); };
  changed.forEach((c, j) => { if (c) { upNew(j); if (fromOld[j] >= 0) upOld(fromOld[j]); } });
  toNew.forEach((j, i) => { if (j < 0) upOld(i); });
  if (!redo.size) return [];
  // sub-items come after their task: from the last, so each task sees the new states of the ones under it
  const next = after.map((t) => t.state);
  for (const p of [...redo].sort((a, b) => b - a)) {
    if (changed[p]) continue;
    const kids = after.flatMap((t, j) => (t.parent === p ? [next[j]] : []));
    if (kids.length) next[p] = fromKids(kids);
  }
  return after.flatMap((t, j) => (next[j] !== t.state ? [{ from: t.pos, to: t.pos + 1, insert: next[j] }] : []));
}

/** Keeps the parent tasks in step with their sub-items while writing (in the same step, so undo takes both back) */
export const taskParents: Extension = EditorState.transactionFilter.of((tr) => {
  if (!tr.docChanged || !(tr.isUserEvent('input') || tr.isUserEvent('delete') || tr.isUserEvent('move')) || tr.isUserEvent('input.format')) return tr;
  const changes = taskParentChanges(tr);
  return changes.length ? [tr, { changes, sequential: true }] : tr;
});

/** "1. [x] ": numbered task item, with the text after it */
const ORDERED_TASK = /^((?:[ \t]*>)*[ \t]*)\d{1,9}[.)][ \t]+\[[ xX-]\]([ \t]+|$)/;

/**
 * Enter in a numbered task item: the new item gets its box too, `2. [ ] ` (CodeMirror continues the box only in
 * bulleted lists: for its parser a box is a task only there). On an item with no text, Enter takes the number and
 * the box away, as it does with an empty item of any other list. The rest is CodeMirror's Enter (numbers after it
 * are renumbered).
 */
export const continueOrderedTask: StateCommand = ({ state, dispatch }) => {
  const r = state.selection.main;
  if (state.selection.ranges.length > 1 || !r.empty) return false;
  const line = state.doc.lineAt(r.head);
  const m = ORDERED_TASK.exec(line.text);
  if (!m || r.head < line.from + m[0].length) return false;
  if (!line.text.slice(m[0].length).trim()) {
    const from = line.from + m[1].length;
    dispatch(state.update({ changes: { from, to: line.to }, selection: { anchor: from }, scrollIntoView: true, userEvent: 'delete' }));
    return true;
  }
  let tr: Transaction | null = null;
  if (!insertNewlineContinueMarkup({ state, dispatch: (t) => { tr = t; } }) || !tr) return false;
  const done: Transaction = tr;
  const head = done.state.selection.main.head;
  const nl = done.state.doc.lineAt(head);
  if (!/^(?:[ \t]*>)*[ \t]*\d{1,9}[.)][ \t]+$/.test(nl.text.slice(0, head - nl.from))) { dispatch(done); return true; }
  const box = ChangeSet.of({ from: head, insert: '[ ] ' }, done.state.doc.length);
  dispatch(state.update({ changes: done.changes.compose(box), selection: { anchor: head + 4 }, scrollIntoView: true, userEvent: 'input' }));
  return true;
};

// ---------- Automatic formatting ----------

/**
 * Line diff (Myers): pairs of equal lines [index in a, index in b], in order. Formatting changes few lines, so the
 * O((N+M)·D) cost stays small; past `maxD` differences it gives up (null).
 */
export function commonLines(a: string[], b: string[], maxD = 2000): [number, number][] | null {
  const n = a.length, m = b.length, off = maxD + 1;
  const v = new Int32Array(2 * off + 1);
  const trace: Int32Array[] = [];
  for (let d = 0; d <= maxD; d++) {
    trace.push(v.slice());
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[off + k - 1] < v[off + k + 1]) ? v[off + k + 1] : v[off + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) { x++; y++; }
      v[off + k] = x;
      if (x >= n && y >= m) {
        // walk back through the trace to collect the diagonals (equal lines)
        const pairs: [number, number][] = [];
        let cx = n, cy = m;
        for (let dd = d; dd > 0; dd--) {
          const pv = trace[dd];
          const kk = cx - cy;
          const prevK = kk === -dd || (kk !== dd && pv[off + kk - 1] < pv[off + kk + 1]) ? kk + 1 : kk - 1;
          const px = pv[off + prevK], py = px - prevK;
          while (cx > px && cy > py) { cx--; cy--; pairs.push([cx, cy]); }
          cx = px; cy = py;
        }
        while (cx > 0 && cy > 0) { cx--; cy--; pairs.push([cx, cy]); }
        return pairs.reverse();
      }
    }
  }
  return null;
}

/** Replaces the text with `next`, changing only the lines that differ (cursor, selection and undo stay sensible). */
export function replaceText(view: EditorView, next: string): boolean {
  const doc = view.state.doc;
  const cur = doc.toString();
  if (cur === next) return false;
  const a = cur.split('\n');
  const b = next.split('\n');
  const pairs = commonLines(a, b);
  if (!pairs) {
    view.dispatch({ changes: { from: 0, to: doc.length, insert: next }, userEvent: 'input.format' });
    return true;
  }
  // offsets of the line starts in the new text
  const startB: number[] = [0];
  for (let i = 0; i < b.length; i++) startB.push(startB[i] + b[i].length + 1);
  const changes: ChangeSpec[] = [];
  // the cursor goes to the matching line of the new text, same column (inside a changed group: same row of the group)
  const head = view.state.selection.main.head;
  const headLine = doc.lineAt(head).number - 1;
  const headCol = head - doc.line(headLine + 1).from;
  let cursor = next.length;
  const place = (line: number) => { cursor = startB[line] + Math.min(headCol, b[line].length); };
  // in a changed group, the new line with the same words (formatting only moves marks and spaces)
  const words = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, '');
  const headWords = words(a[headLine]);
  const sameWords = (from: number, to: number) => {
    if (!headWords) return -1;
    for (let j = from; j < to; j++) if (words(b[j]) === headWords) return j;
    return -1;
  };
  let ia = 0, ib = 0;
  for (const [pa, pb] of [...pairs, [a.length, b.length] as [number, number]]) {
    if (headLine >= ia && headLine < pa && pb > ib) {
      const j = sameWords(ib, pb);
      place(j >= 0 ? j : ib + Math.min(headLine - ia, pb - ib - 1));
    }
    else if (headLine >= ia && headLine < pa) place(Math.min(pb, b.length - 1));   // its line was removed: the next one
    else if (headLine === pa && pa < a.length) place(pb);
    if (pa > ia || pb > ib) {
      // lines ia..pa-1 of the old text become lines ib..pb-1 of the new one (the line breaks go with them)
      if (ia >= a.length) {
        // lines added after the last line, which has no line break of its own
        changes.push({ from: doc.length, insert: '\n' + b.slice(ib, pb).join('\n') });
      } else if (ib >= b.length) {
        // last lines removed: the line break before them goes too
        changes.push({ from: doc.line(ia).to, to: doc.length });
      } else {
        const from = doc.line(ia + 1).from;
        const to = pa < a.length ? doc.line(pa + 1).from : doc.length;
        changes.push({ from, to, insert: next.slice(startB[ib], Math.min(startB[pb], next.length)) });
      }
    }
    ia = pa + 1; ib = pb + 1;
  }
  view.dispatch({ changes, selection: { anchor: cursor }, scrollIntoView: true, userEvent: 'input.format' });
  if (view.state.doc.toString() !== next) {
    // safety net: whatever went wrong above, the result is the formatted text
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: next }, selection: { anchor: Math.min(cursor, next.length) }, userEvent: 'input.format' });
  }
  return true;
}

export type CaseMode = 'lower' | 'upper' | 'sentence' | 'title';

/** Text in one of the case modes: all lower, ALL UPPER, First letter of each sentence (and line), Each Word. */
export function convertCase(text: string, mode: CaseMode): string {
  if (mode === 'upper') return text.toUpperCase();
  const low = text.toLowerCase();
  if (mode === 'lower') return low;
  if (mode === 'sentence') {
    // the first letter of the text, of each line (after its Markdown marks) and after . ! ?
    return low.replace(/(^[^\p{L}]*|[.!?]\s+[^\p{L}\n]*|\n[^\p{L}\n]*)(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase());
  }
  // every word: a letter after anything that is not a letter, a digit or an apostrophe (l'anno -> L'anno)
  return low.replace(/(^|[^\p{L}\p{N}'’])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase());
}

/** Changes the case of the selections (of the word at the cursor when nothing is selected); the text stays selected. */
export function changeCase(view: EditorView, mode: CaseMode): boolean {
  const { state } = view;
  const ranges = state.selection.ranges.map((r) => {
    if (!r.empty) return { from: r.from, to: r.to };
    const w = state.wordAt(r.head);
    return w ? { from: w.from, to: w.to } : null;
  }).filter((r): r is { from: number; to: number } => !!r);
  if (!ranges.length) return false;
  // (ß -> SS: the length can change, the selections follow)
  let delta = 0;
  const changes = ranges.map((r) => ({ from: r.from, to: r.to, insert: convertCase(state.sliceDoc(r.from, r.to), mode) }));
  const selected = changes.map((c) => {
    const from = c.from + delta;
    delta += c.insert.length - (c.to - c.from);
    return EditorSelection.range(from, from + c.insert.length);
  });
  view.dispatch({
    changes,
    selection: EditorSelection.create(selected),
    userEvent: 'input.format',
  });
  view.focus();
  return true;
}

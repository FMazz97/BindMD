// CodeMirror configuration of the Markdown editor: colors (design 6.2), search, Ctrl+click on links, code blocks.
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { yaml } from '@codemirror/lang-yaml';
import { html } from '@codemirror/lang-html';
import { HighlightStyle, syntaxHighlighting, syntaxTree } from '@codemirror/language';
import { highlightSelectionMatches, openSearchPanel, search, searchKeymap } from '@codemirror/search';
import { Compartment, EditorState, Prec, RangeSetBuilder, type Extension } from '@codemirror/state';
import {
  Decoration, drawSelection, EditorView, highlightActiveLine, highlightActiveLineGutter, hoverTooltip, keymap, lineNumbers,
  ViewPlugin, type DecorationSet, type ViewUpdate,
} from '@codemirror/view';
import { tags } from '@lezer/highlight';
import type { Language } from '../../../shared/types';
import { CONFLICT_END, CONFLICT_MIDDLE, CONFLICT_START } from './merge3';
import { importedLines, importedTooltip } from './imported';
import { named, undoNames } from './undoNames';
import { continueOrderedTask, emphasisBackspace, emphasisEnter, emphasisHandler, MD_BRACKETS, quoteAfterQuoteHandler, taskParents, toggleInline, wrapOnType } from './formatting';
import { tableEditing } from './tables';

/** Colors of the Markdown elements; the values are CSS variables defined for both themes in styles.css. */
const markdownStyle = HighlightStyle.define([
  // one rule for every level: a second rule on a tag replaces the first (h1 and h2 lost their color), same size as the text
  { tag: [tags.heading1, tags.heading2, tags.heading3, tags.heading4, tags.heading5, tags.heading6], fontWeight: '700', color: 'var(--md-heading)' },
  { tag: tags.comment, color: 'var(--md-comment)' },
  { tag: tags.monospace, color: 'var(--md-code)' },
  { tag: tags.link, color: 'var(--md-link)' },
  { tag: tags.url, color: 'var(--md-url)', textDecoration: 'underline' },
  { tag: tags.strong, fontWeight: '700', color: 'var(--md-strong)' },
  { tag: tags.emphasis, fontStyle: 'italic', color: 'var(--md-emphasis)' },
  { tag: tags.processingInstruction, color: 'var(--md-mark)' },
  { tag: [tags.labelName, tags.string], color: 'var(--md-mark)' },
  { tag: tags.quote, color: 'var(--md-quote)' },
  { tag: tags.contentSeparator, color: 'var(--md-mark)' },
  { tag: [tags.escape, tags.character], color: 'var(--md-mark)' },
]);

/** Colors of the YAML files (bindmd.yaml, .markdownlint.yaml): keys, values, comments */
const yamlStyle = HighlightStyle.define([
  { tag: [tags.definition(tags.propertyName), tags.propertyName], color: 'var(--md-heading)', fontWeight: '600' },
  { tag: tags.comment, color: 'var(--md-comment)', fontStyle: 'italic' },
  { tag: [tags.string, tags.special(tags.string)], color: 'var(--md-code)' },
  { tag: [tags.number, tags.bool, tags.null, tags.keyword], color: 'var(--md-link)' },
  { tag: [tags.punctuation, tags.separator, tags.meta], color: 'var(--md-mark)' },
  // SVG (XML read by the HTML parser)
  { tag: tags.tagName, color: 'var(--md-heading)', fontWeight: '600' },
  { tag: tags.attributeName, color: 'var(--md-link)' },
  { tag: tags.attributeValue, color: 'var(--md-code)' },
  { tag: [tags.angleBracket, tags.processingInstruction, tags.documentMeta], color: 'var(--md-mark)' },
]);

const editorTheme = EditorView.theme({
  '&': { height: '100%', color: 'var(--fg)', backgroundColor: 'var(--bg)' },
  '.cm-scroller': { fontFamily: '"JetBrains Mono", Consolas, monospace', fontSize: 'var(--editor-font-size, 13px)', lineHeight: '1.6' },
  '.cm-content': { padding: '12px 0 40vh', caretColor: 'var(--fg)' },
  '.cm-line': { padding: '0 16px 0 8px' },
  '.cm-gutters': { backgroundColor: 'var(--bg)', color: 'var(--md-gutter)', border: 'none' },
  '.cm-activeLine': { backgroundColor: 'var(--md-active-line)' },
  '.cm-activeLineGutter': { backgroundColor: 'transparent', color: 'var(--fg)' },
  '.cm-cursor': { borderLeftColor: 'var(--fg)' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': { backgroundColor: 'var(--md-selection) !important' },
  '.cm-selectionMatch': { backgroundColor: 'var(--md-match)' },
  '.cm-searchMatch': { backgroundColor: 'var(--md-search)', outline: '1px solid var(--attention)' },
  '.cm-searchMatch-selected': { backgroundColor: 'var(--md-search-current)' },
  '.cm-md-codeblock': { backgroundColor: 'var(--md-codeblock)' },
  '.cm-conflict-marker': { backgroundColor: 'var(--conflict-marker)', fontWeight: '600' },
  '.cm-conflict-mine': { backgroundColor: 'var(--conflict-mine)' },
  '.cm-conflict-theirs': { backgroundColor: 'var(--conflict-theirs)' },
  '.cm-imported': { backgroundColor: 'var(--imported-line)' },
  '.cm-imported-tip': { padding: '4px 8px', maxWidth: '420px', fontFamily: "-apple-system, 'Segoe UI', 'Noto Sans', sans-serif", fontSize: '12px' },
  '.cm-panels': { backgroundColor: 'var(--bg-subtle)', color: 'var(--fg)', borderColor: 'var(--border)' },
  '.cm-panels-top': { borderBottom: '1px solid var(--border)' },
  // warnings (phase 5): tooltip with the text of the warning and the "Fix" / "Turn off" buttons
  '.cm-tooltip': { backgroundColor: 'var(--bg-subtle)', color: 'var(--fg)', border: '1px solid var(--border)', borderRadius: '6px', boxShadow: 'var(--shadow)' },
  '.cm-tooltip-lint': { padding: '2px 0', fontFamily: 'system-ui, "Segoe UI", sans-serif', fontSize: '12px', maxWidth: '480px' },
  '.cm-diagnostic': { padding: '4px 10px 6px', marginLeft: '0' },
  '.cm-diagnostic-warning': { borderLeft: '4px solid var(--attention)' },
  '.cm-diagnostic-error': { borderLeft: '4px solid var(--danger)' },
  '.cm-diagnostic-info': { borderLeft: '4px solid var(--accent)' },
  '.cm-diagnosticSource': { color: 'var(--fg-muted)', opacity: '1', fontSize: '11px' },
  '.cm-diagnosticAction': {
    backgroundColor: 'var(--btn-bg)', color: 'var(--fg)', border: '1px solid var(--btn-border)', borderRadius: '6px',
    padding: '1px 8px', marginLeft: '0', marginRight: '6px', marginTop: '6px', font: 'inherit', cursor: 'pointer',
  },
  '.cm-diagnosticAction:hover': { backgroundColor: 'var(--btn-hover)' },
  '.cm-diagnosticText': { display: 'block' },
  // warning marks next to the line numbers: a dot with the color of the warnings panel
  '.cm-gutter-lint': { width: '14px' },
  '.cm-gutter-lint .cm-gutterElement': { padding: 'calc(0.8em - 4px) 0 0', display: 'flex', alignItems: 'flex-start', justifyContent: 'center' },
  '.cm-lint-marker': { width: '8px', height: '8px', borderRadius: '50%', content: 'normal' },
  '.cm-lint-marker.cm-lint-marker-warning': { content: 'normal', backgroundColor: 'var(--attention)' },
  '.cm-lint-marker.cm-lint-marker-error': { content: 'normal', backgroundColor: 'var(--danger)' },
  '.cm-lint-marker.cm-lint-marker-info': { content: 'normal', backgroundColor: 'var(--accent)' },
  '.cm-cell-placeholder': { color: 'var(--fg-muted)', opacity: '0.6', fontStyle: 'italic', pointerEvents: 'none', paddingRight: '1ch' },
  '.cm-link-tooltip': { padding: '3px 8px', fontFamily: 'system-ui, "Segoe UI", sans-serif', fontSize: '12px', color: 'var(--fg-muted)' },
  '.cm-link-tooltip button': { background: 'none', border: 'none', padding: '0', font: 'inherit', color: 'var(--accent)', cursor: 'pointer' },
  '.cm-link-tooltip button:hover': { textDecoration: 'underline' },
  '.cm-search': { fontFamily: 'inherit', fontSize: '12px', padding: '6px 8px' },
  '.cm-search input, .cm-search button': { fontSize: '12px' },
  '.cm-textfield': {
    border: '1px solid var(--btn-border)', borderRadius: '6px', background: 'var(--bg)', color: 'var(--fg)', padding: '3px 6px',
  },
  '.cm-button': {
    backgroundImage: 'none', background: 'var(--btn-bg)', border: '1px solid var(--btn-border)', borderRadius: '6px',
    color: 'var(--fg)', padding: '2px 8px',
  },
  '.cm-search label': { display: 'inline-flex', alignItems: 'center', gap: '3px' },
});

/** Light background on the lines of fenced code blocks. */
const codeBlockLines = ViewPlugin.fromClass(class {
  decorations: DecorationSet;
  constructor(view: EditorView) { this.decorations = this.build(view); }
  update(u: ViewUpdate) {
    if (u.docChanged || u.viewportChanged || syntaxTree(u.startState) !== syntaxTree(u.state)) this.decorations = this.build(u.view);
  }
  build(view: EditorView): DecorationSet {
    const b = new RangeSetBuilder<Decoration>();
    const line = Decoration.line({ class: 'cm-md-codeblock' });
    for (const { from, to } of view.visibleRanges) {
      syntaxTree(view.state).iterate({
        from, to,
        enter: (node) => {
          if (node.name !== 'FencedCode' && node.name !== 'CodeBlock') return;
          for (let pos = node.from; pos <= node.to;) {
            const l = view.state.doc.lineAt(pos);
            if (l.from >= from - 1 && l.from <= to) b.add(l.from, l.from, line);
            pos = l.to + 1;
          }
          return false;
        },
      });
    }
    return b.finish();
  }
}, { decorations: (v) => v.decorations });

/**
 * Conflicts left by a merge (merge3.ts): the marker lines in grey, the editor's version in green, the version on disk
 * in blue, as in VS Code. The whole text is read (conflicts are rare and the lines are only tested at their first
 * character), so a block that starts above the visible part keeps its colors.
 */
const conflictLines = ViewPlugin.fromClass(class {
  decorations: DecorationSet;
  constructor(view: EditorView) { this.decorations = this.build(view); }
  update(u: ViewUpdate) { if (u.docChanged) this.decorations = this.build(u.view); }
  build(view: EditorView): DecorationSet {
    const b = new RangeSetBuilder<Decoration>();
    const marker = Decoration.line({ class: 'cm-conflict-marker' });
    const mine = Decoration.line({ class: 'cm-conflict-mine' });
    const theirs = Decoration.line({ class: 'cm-conflict-theirs' });
    const doc = view.state.doc;
    let side: 0 | 1 | 2 = 0;   // outside, editor's lines, disk's lines
    let pos = 0;
    for (const iter = doc.iterLines(); !iter.next().done;) {
      const text = iter.value;
      const c = text.charCodeAt(0);
      if (c === 60 && CONFLICT_START.test(text)) { side = 1; b.add(pos, pos, marker); }
      else if (side === 1 && c === 61 && CONFLICT_MIDDLE.test(text)) { side = 2; b.add(pos, pos, marker); }
      else if (side && c === 62 && CONFLICT_END.test(text)) { side = 0; b.add(pos, pos, marker); }
      else if (side) b.add(pos, pos, side === 1 ? mine : theirs);
      pos += text.length + 1;
    }
    return b.finish();
  }
}, { decorations: (v) => v.decorations });

/** Start of a line that its wrapped parts line up with: indentation, quote marks, list marker and task box */
const HANG_RE = /^[ \t]*(?:>[ \t]?|(?:[-*+]|\d{1,9}[.)])[ \t]+(?:\[[ xX-]\][ \t]+)?)*/;

/** Width in columns of the start of a line (tabs to the next multiple of the tab size). */
function hangWidth(text: string, tabSize: number): number {
  const lead = HANG_RE.exec(text)![0];
  if (lead.length === text.length) return 0;   // a line of spaces only: nothing to line up with
  let col = 0;
  for (const ch of lead) col = ch === '\t' ? col + tabSize - (col % tabSize) : col + 1;
  return col;
}

/** Wrapped lines continue under their text, not at the left edge: indented lines, list items, quotes. */
const hangingIndent = ViewPlugin.fromClass(class {
  decorations: DecorationSet;
  constructor(view: EditorView) { this.decorations = this.build(view); }
  update(u: ViewUpdate) { if (u.docChanged || u.viewportChanged) this.decorations = this.build(u.view); }
  build(view: EditorView): DecorationSet {
    const b = new RangeSetBuilder<Decoration>();
    const tab = view.state.tabSize;
    for (const { from, to } of view.visibleRanges) {
      for (let pos = from; pos <= to;) {
        const line = view.state.doc.lineAt(pos);
        const n = hangWidth(line.text, tab);
        if (n) b.add(line.from, line.from, Decoration.line({ attributes: { style: `padding-left: calc(${n}ch + 8px); text-indent: -${n}ch` } }));
        pos = line.to + 1;
      }
    }
    return b.finish();
  }
}, { decorations: (v) => v.decorations });

/** Address of the link under `pos`: the URL of [text](url), <url>, or a bare autolink. */
export function linkAt(state: EditorState, pos: number): string | null {
  return linkRangeAt(state, pos)?.url ?? null;
}

/** Link under `pos` with the part of the text it covers (the whole [text](url), or the address alone). */
function linkRangeAt(state: EditorState, pos: number, side: -1 | 1 = 1): { url: string; from: number; to: number } | null {
  const node = syntaxTree(state).resolveInner(pos, side);
  for (let n: typeof node | null = node; n; n = n.parent) {
    if (n.name === 'Link' || n.name === 'Image') {
      const url = n.getChild('URL');
      return url ? { url: state.sliceDoc(url.from, url.to).replace(/^<|>$/g, ''), from: n.from, to: n.to } : null;
    }
    if ((n.name === 'URL' && n.parent?.name !== 'Link' && n.parent?.name !== 'Image') || n.name === 'Autolink') {
      return { url: state.sliceDoc(n.from, n.to).replace(/^<|>$/g, ''), from: n.from, to: n.to };
    }
  }
  return null;
}

/** Mouse over a link: "Follow link (Ctrl + click)", clickable, as in VS Code. */
function linkTooltip(open: (url: string) => void): Extension {
  return hoverTooltip((view, pos, side) => {
    const link = linkRangeAt(view.state, pos, side);
    if (!link) return null;
    return {
      pos: link.from, end: link.to, above: true,
      create: () => {
        const dom = document.createElement('div');
        dom.className = 'cm-link-tooltip';
        const a = document.createElement('button');
        a.textContent = view.state.phrase('Follow link');
        a.title = link.url;
        a.addEventListener('mousedown', (e) => { e.preventDefault(); open(link.url); });
        const hint = document.createElement('span');
        hint.textContent = ` (${view.state.phrase('Ctrl + click')})`;
        dom.append(a, hint);
        // above the point of the link where the mouse is, not at its start; it stays open over the whole link
        return { dom, getCoords: () => view.coordsAtPos(pos, side) ?? view.coordsAtPos(link.from)! };
      },
    };
  }, { hoverTime: 350 });
}

/** Ctrl+click on a link calls `open` with its address. */
function ctrlClickLinks(open: (url: string) => void): Extension {
  return EditorView.domEventHandlers({
    mousedown(e, view) {
      if (!(e.ctrlKey || e.metaKey) || e.button !== 0) return false;
      const pos = view.posAtCoords({ x: e.clientX, y: e.clientY });
      if (pos == null) return false;
      const url = linkAt(view.state, pos);
      if (!url) return false;
      e.preventDefault();
      open(url);
      return true;
    },
  });
}

/** Italian texts of the search panel (CodeMirror phrases). */
const ITALIAN: Record<string, string> = {
  Find: 'Trova', Replace: 'Sostituisci', next: 'successivo', previous: 'precedente', all: 'tutti',
  'match case': 'maiuscole/minuscole', 'by word': 'parola intera', regexp: 'espressione regolare',
  replace: 'sostituisci', 'replace all': 'sostituisci tutto', close: 'chiudi', 'current match': 'risultato corrente',
  'replaced $ matches': 'sostituiti $ risultati', 'replaced match on line $': 'sostituito il risultato alla riga $',
  'on line': 'alla riga', 'Go to line': 'Vai alla riga', go: 'vai',
  'Follow link': 'Apri il link', 'Ctrl + click': 'Ctrl + clic', 'Title $': 'Titolo $', Text: 'Testo',
};

export const phrasesCompartment = new Compartment();
export const phrasesFor = (lang: Language): Extension => (lang === 'it' ? EditorState.phrases.of(ITALIAN) : []);

/** Ctrl+H: search panel with the cursor in the "replace" field. */
function openReplace(view: EditorView): boolean {
  openSearchPanel(view);
  setTimeout(() => (view.dom.querySelector('.cm-search input[name=replace]') as HTMLInputElement | null)?.focus(), 0);
  return true;
}

export interface EditorCallbacks {
  onDocChanged: (view: EditorView) => void;
  onOpenLink: (url: string) => void;
  /** Alt+Shift+F: automatic formatting of the document */
  onFormat: (view: EditorView) => void;
  /** Line heights changed (lines measured after scrolling, wrapping, folding): positions computed earlier are stale */
  onHeightChanged?: () => void;
}

/** Extensions shared by all the editor tabs. */
export function editorExtensions(cb: EditorCallbacks, lang: Language): Extension[] {
  return [
    lineNumbers(),
    highlightActiveLineGutter(),
    history(),
    undoNames,
    importedLines,
    importedTooltip,
    drawSelection(),
    highlightActiveLine(),
    highlightSelectionMatches(),
    EditorView.lineWrapping,
    EditorState.tabSize.of(4),
    markdown({ base: markdownLanguage, addKeymap: true }),
    syntaxHighlighting(markdownStyle),
    codeBlockLines,
    conflictLines,
    hangingIndent,
    tableEditing,
    search({ top: true }),
    phrasesCompartment.of(phrasesFor(lang)),
    wrapOnType,
    // an opening bracket or a quote writes its closing one after the cursor (quotes not after a letter: see MD_BRACKETS)
    quoteAfterQuoteHandler,
    // * _ ~ make a pair like brackets (`*|*`, again `**|**`); space, Enter and Backspace in an empty pair: see formatting.ts
    emphasisHandler,
    taskParents,
    Prec.highest(keymap.of([{ key: 'Enter', run: emphasisEnter }, { key: 'Enter', run: continueOrderedTask }, { key: 'Backspace', run: emphasisBackspace }])),
    closeBrackets(),
    EditorState.languageData.of(() => [{ closeBrackets: { brackets: MD_BRACKETS } }]),
    keymap.of([
      ...closeBracketsKeymap,
      { key: 'Mod-h', run: openReplace },
      { key: 'Mod-b', run: named('actBold', (v) => toggleInline(v, '**')) },
      { key: 'Mod-i', run: named('actItalic', (v) => toggleInline(v, '_')) },
      { key: 'Shift-Alt-f', run: (v) => { cb.onFormat(v); return true; }, preventDefault: true }, ...searchKeymap, ...historyKeymap, ...defaultKeymap, indentWithTab]),
    ctrlClickLinks(cb.onOpenLink),
    linkTooltip(cb.onOpenLink),
    EditorView.updateListener.of((u) => {
      if (u.docChanged) cb.onDocChanged(u.view);
      if (u.heightChanged || u.geometryChanged) cb.onHeightChanged?.();
    }),
    editorTheme,
  ];
}

/** Extensions of the YAML files: plain editing with colors, no preview, no Markdown commands or warnings. */
/** YAML files, and SVG files (`language` 'xml'): the editor without the Markdown commands */
export function yamlExtensions(cb: Pick<EditorCallbacks, 'onDocChanged'>, lang: Language, language: 'yaml' | 'xml' = 'yaml'): Extension[] {
  return [
    lineNumbers(),
    highlightActiveLineGutter(),
    history(),
    undoNames,
    importedLines,
    importedTooltip,
    drawSelection(),
    highlightActiveLine(),
    highlightSelectionMatches(),
    EditorState.tabSize.of(2),
    language === 'xml' ? html({ autoCloseTags: false }) : yaml(),
    syntaxHighlighting(yamlStyle),
    search({ top: true }),
    phrasesCompartment.of(phrasesFor(lang)),
    closeBrackets(),
    EditorState.languageData.of(() => [{ closeBrackets: { brackets: language === 'xml' ? ['(', '[', '{', '"', "'"] : ['(', '[', '{', '"'] } }]),
    keymap.of([...closeBracketsKeymap, { key: 'Mod-h', run: openReplace }, ...searchKeymap, ...historyKeymap, ...defaultKeymap, indentWithTab]),
    EditorView.updateListener.of((u) => { if (u.docChanged) cb.onDocChanged(u.view); }),
    editorTheme,
  ];
}

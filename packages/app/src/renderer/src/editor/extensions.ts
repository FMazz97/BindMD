// CodeMirror configuration of the Markdown editor: colors (design 6.2), search, Ctrl+click on links, code blocks.
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { HighlightStyle, syntaxHighlighting, syntaxTree } from '@codemirror/language';
import { highlightSelectionMatches, openSearchPanel, search, searchKeymap } from '@codemirror/search';
import { Compartment, EditorState, RangeSetBuilder, type Extension } from '@codemirror/state';
import {
  Decoration, drawSelection, EditorView, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers,
  ViewPlugin, type DecorationSet, type ViewUpdate,
} from '@codemirror/view';
import { tags } from '@lezer/highlight';
import type { Language } from '../../../shared/types';
import { toggleInline, wrapOnType } from './formatting';

/** Colors of the Markdown elements; the values are CSS variables defined for both themes in styles.css. */
const markdownStyle = HighlightStyle.define([
  { tag: [tags.heading1, tags.heading2, tags.heading3, tags.heading4, tags.heading5, tags.heading6], fontWeight: '700', color: 'var(--md-heading)' },
  { tag: tags.heading1, fontSize: '1.15em' },
  { tag: tags.heading2, fontSize: '1.08em' },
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
  '.cm-panels': { backgroundColor: 'var(--bg-subtle)', color: 'var(--fg)', borderColor: 'var(--border)' },
  '.cm-panels-top': { borderBottom: '1px solid var(--border)' },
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

/** Address of the link under `pos`: the URL of [text](url), <url>, or a bare autolink. */
export function linkAt(state: EditorState, pos: number): string | null {
  let node = syntaxTree(state).resolveInner(pos, 1);
  for (let n: typeof node | null = node; n; n = n.parent) {
    if (n.name === 'URL' || n.name === 'Autolink') {
      return state.sliceDoc(n.from, n.to).replace(/^<|>$/g, '');
    }
    if (n.name === 'Link' || n.name === 'Image') {
      const url = n.getChild('URL');
      return url ? state.sliceDoc(url.from, url.to).replace(/^<|>$/g, '') : null;
    }
    node = n;
  }
  return null;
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
}

/** Extensions shared by all the editor tabs. */
export function editorExtensions(cb: EditorCallbacks, lang: Language): Extension[] {
  return [
    lineNumbers(),
    highlightActiveLineGutter(),
    history(),
    drawSelection(),
    highlightActiveLine(),
    highlightSelectionMatches(),
    EditorView.lineWrapping,
    EditorState.tabSize.of(4),
    markdown({ base: markdownLanguage, addKeymap: true }),
    syntaxHighlighting(markdownStyle),
    codeBlockLines,
    search({ top: true }),
    phrasesCompartment.of(phrasesFor(lang)),
    wrapOnType,
    keymap.of([
      { key: 'Mod-h', run: openReplace },
      { key: 'Mod-b', run: (v) => toggleInline(v, '**') },
      { key: 'Mod-i', run: (v) => toggleInline(v, '_') },
      { key: 'Shift-Alt-f', run: (v) => { cb.onFormat(v); return true; }, preventDefault: true }, ...searchKeymap, ...historyKeymap, ...defaultKeymap, indentWithTab]),
    ctrlClickLinks(cb.onOpenLink),
    EditorView.updateListener.of((u) => { if (u.docChanged) cb.onDocChanged(u.view); }),
    editorTheme,
  ];
}

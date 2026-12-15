// Tabs, Markdown editor and live preview of the open workspace.
import { EditorState } from '@codemirror/state';
import { redo, redoDepth, undo, undoDepth } from '@codemirror/commands';
import { EditorView } from '@codemirror/view';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { DEFAULT_SETTINGS, FONT_SIZES, type AppSettings, type Language, type UnsavedChoice, type WarningInfo, type WorkspaceInfo } from '../../shared/types';
import type { ConfirmRequest } from './ConfirmDialog';
import { t as translate } from '../../shared/i18n';
import { warningText } from '../../shared/warnings';
import { editorExtensions, phrasesCompartment, phrasesFor, yamlExtensions } from './editor/extensions';
import { anchors, editorHeadings, normalize, syncScroll, type Anchor, type PreviewHeading } from './editor/sync';
import { IconArrow, IconClose, IconFile, IconImage, IconMarkdown } from './icons';
import { useT } from './i18n';
import { Preview, type PreviewHandle } from './Preview';
import { FormatBar } from './FormatBar';
import { replaceText, toggleTask } from './editor/formatting';
import { applyLineFix, disableRuleAt, lintExtension, relint } from './editor/lint';
import { imageAt, insertImage, type ImageTarget } from './editor/images';
import { nameEffect, nameNext, stepNames, type StepName } from './editor/undoNames';
import { countConflicts, merge3 } from './editor/merge3';
import { changedLines, markImported, withImported } from './editor/imported';
import { ImageDialog, type ImageRequest } from './ImageDialog';

const api = window.bindmd;
const PREVIEW_DELAY = 300;
const AUTOSAVE_DELAY = 1000;
const IMAGE_EXT = /\.(png|jpe?g|gif|svg|webp)$/i;
const YAML_EXT = /\.ya?ml$/i;

// SVG: its text in the editor, the picture in the preview
type DocKind = 'md' | 'yaml' | 'svg' | 'image';
const kindOf = (path: string): DocKind => (/\.svg$/i.test(path) ? 'svg' : IMAGE_EXT.test(path) ? 'image' : YAML_EXT.test(path) ? 'yaml' : 'md');
const svgUrl = (text: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;

export interface Toast {
  kind: 'success' | 'error' | 'warning' | 'info';
  /** Tinted all over (a choice that matters), not only on its left edge */
  strong?: boolean;
  title: string;
  text?: string;
  /** Buttons; `title` explains what they do (mouse over) */
  actions?: { label: string; run: () => void; title?: string }[];
  sticky?: boolean;
  /** A new message with the same key replaces the old one (e.g. a file changed several times by another program) */
  key?: string;
  /** Explanation of the "Close" button */
  dismissTitle?: string;
}

// Files are named by keys "<workspace id>/<path from its root>": several workspaces can be open together.
export interface EditorAreaHandle {
  /** Opens a file in a tab; focus: false leaves the keyboard where it is (a click in the tree) */
  open(key: string, frag?: string, focus?: boolean): Promise<void>;
  /** Saves the file of the active tab; false if it could not be saved */
  saveActive(): Promise<boolean>;
  /** Keys of the open files with unsaved changes */
  dirtyKeys(): string[];
  /** Saves these files; false if one could not be saved */
  saveKeys(keys: string[]): Promise<boolean>;
  /** Saves these files as the user asked ("Save" menu): asks first about the ones with conflicts still marked */
  saveMany(keys: string[]): Promise<boolean>;
  /** Runs a write of BindMD into files of a workspace (print settings, align, move): the open files take the new text as
   *  an edit (Ctrl+Z brings the old one back), without the message and the highlight of a change made by another program */
  ownWrite<T>(id: number, run: () => Promise<T>): Promise<T>;
  /** Closes these tabs without asking (unsaved changes are lost) */
  closeKeys(keys: string[]): void;
  /** Keys of the files open in tabs */
  openKeys(): string[];
  filesChanged(): Promise<void>;
  renamed(from: string, to: string): void;
  removed(rel: string): void;
  /** Opens a file at a line (warnings panel) */
  reveal(rel: string, line?: number, column?: number): Promise<void>;
  /** "Fix" of a markdownlint warning: false if the text changed since the check */
  fixWarning(w: WarningInfo): Promise<boolean>;
  /** "Turn off" of a markdownlint warning: START/STOP markers around its block */
  disableWarning(w: WarningInfo): Promise<boolean>;
  /** Texts of the open files with unsaved changes ("Fix all" works on them instead of the disk) */
  dirtyTexts(): Record<string, string>;
  /** New text of an open file, as an edit (undo brings the old one back) */
  setText(rel: string, text: string): void;
  /** Undo / Redo in the open file (toolbar buttons, as Ctrl+Z / Ctrl+Y), `steps` times (their menus) */
  undo(steps?: number): void;
  redo(steps?: number): void;
  /** Names of the steps of Undo and Redo in the open file, the next one first (menus of the buttons) */
  historySteps(): { undo: StepName[]; redo: StepName[] };
}

interface Props {
  /** The open workspaces: their settings for the files of each (markers, page width, excluded zones) */
  workspaces: WorkspaceInfo[];
  settings: AppSettings;
  lang: Language;
  dark: boolean;
  toast: (t: Toast) => void;
  onActiveChange: (rel: string | null) => void;
  /** Unsaved changes in any file, and in the file of the active tab */
  onDirtyChange: (dirty: boolean, activeDirty: boolean) => void;
  /** "Open as single file" of the tab menu: the tab was closed, the file opens as a workspace of its own */
  onOpenSingle?: (key: string) => void;
  /** What Undo / Redo can do in the open file (buttons of the toolbar) */
  onHistoryChange?: (h: { undo: boolean; redo: boolean }) => void;
  /** Zoom of the preview: 0 = fit to the room (50%–125%), otherwise the factor chosen in this session */
  previewZoom: number;
  onZoomChange: (zoom: number) => void;
  /** New font size of the editor (Ctrl + wheel, Ctrl + +/-/0 in the editor) */
  onFontSize: (px: number) => void;
  /** Warnings of the open file checked from its current text (they replace those read from the disk) */
  onLiveWarnings?: (rel: string, warnings: WarningInfo[]) => void;
  /** Asks a question in a dialog of the app; resolves with the value of the chosen button */
  ask: (req: ConfirmRequest) => Promise<string>;
}

interface Doc {
  path: string;
  kind: DocKind;
  state?: EditorState;
  saved: string;
  eol: 'lf' | 'crlf';
  bom: boolean;
  scrollTop: number;
  /** Deleted or moved by another program */
  missing?: boolean;
  /** Changed on disk by another program while it had unsaved changes, the user has not chosen yet: no autosave (it
   *  would overwrite the other program's changes without a choice) until a choice or a save by hand */
  held?: boolean;
  /** Version of an image, so that the view reloads it when it changes on disk */
  stamp: number;
}

interface TabInfo { path: string; kind: DocKind; dirty: boolean }

const baseName = (p: string) => p.split('/').pop() ?? p;
const dirOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');

/** Workspace number and path from its root of a file key */
export const splitKey = (key: string) => { const i = key.indexOf('/'); return { ws: Number(key.slice(0, i)), rel: key.slice(i + 1) }; };

/** Resolves a link written in the file `key` to the key of its target, or null when it leaves the root. */
function resolveLink(key: string, url: string): { path: string; frag: string } | null {
  const { ws, rel: file } = splitKey(key);
  const [rawPath, frag = ''] = url.split('#');
  let path: string;
  try { path = decodeURIComponent(rawPath); } catch { path = rawPath; }
  const parts = (path.startsWith('/') ? path : `${dirOf(file)}/${path}`).split('/');
  const out: string[] = [];
  for (const seg of parts) {
    if (!seg || seg === '.') continue;
    if (seg === '..') { if (!out.length) return null; out.pop(); } else out.push(seg);
  }
  return { path: `${ws}/${out.join('/')}`, frag };
}

/** Panes: width of the splitter, of the bar of a hidden side; smallest preview (part of the width); a side hides when
 *  the drag would make it this part of its smallest width */
const SPLITTER_PX = 4;
const BAR_PX = 26;
const PREVIEW_MIN = 0.2;
const COLLAPSE_AT = 0.5;
const SVG_EDITOR_MIN = 200;

/** Width of a vertical scrollbar (the preview page always has one; an SVG picture never does) */
let scrollbarPx: number | null = null;
function scrollbarWidth(): number {
  if (scrollbarPx === null) {
    const d = document.createElement('div');
    d.style.cssText = 'position:absolute;top:-200px;width:100px;height:100px;overflow:scroll';
    document.body.appendChild(d);
    scrollbarPx = d.offsetWidth - d.clientWidth;
    d.remove();
  }
  return scrollbarPx;
}

const isDirty = (d: Doc) => d.kind !== 'image' && !!d.state && (d.missing || d.state.doc.toString() !== d.saved);

interface TopLine { path: string | null; pos: number; offset: number }
/** The line at the top of an editor: where it starts in the document and how far it is scrolled into it */
function topOf(v: EditorView, path: string | null): TopLine {
  const top = v.scrollDOM.scrollTop;
  const block = v.lineBlockAtHeight(top);
  return { path, pos: block.from, offset: top - block.top };
}

export const EditorArea = forwardRef<EditorAreaHandle, Props>(function EditorArea(props, ref) {
  const t = useT();
  const { settings, lang, dark, toast } = props;
  const docs = useRef(new Map<string, Doc>());
  const [tabs, setTabs] = useState<TabInfo[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const activeRef = useRef<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [split, setSplit] = useState(0.5);
  // the next activation gives the keyboard to the editor (not after a click in the tree)
  const focusNext = useRef(true);
  // SVG shown in the preview, from the text being edited
  const [svgText, setSvgText] = useState('');
  const svgTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // a side hidden in a thin bar; the split to go back to when it opens again (the one before the drag or the button)
  const [collapsed, setCollapsed] = useState<'editor' | 'preview' | null>(null);
  const restoreSplit = useRef(0.5);
  // smallest width of the editor: its first row of buttons, up to "Details" (FormatBar measures it)
  const [editorMin, setEditorMin] = useState(360);
  // "Image" dialog: the request and the image of the text being edited (null: a new one at the cursor)
  const [imageReq, setImageReq] = useState<(ImageRequest & { target: ImageTarget | null }) | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const panes = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const preview = useRef<PreviewHandle>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  /** Workspace of a file key (its markers, page width, excluded zones) */
  const wsOf = (key: string | null): WorkspaceInfo | undefined => {
    const id = key ? splitKey(key).ws : NaN;
    return propsRef.current.workspaces.find((w) => w.id === id);
  };
  const markersOf = (key: string | null) => wsOf(key)?.lintMarkers ?? { start: '', stop: '', known: [] } as unknown as WorkspaceInfo['lintMarkers'];

  // ---------- tabs and dirty state ----------

  const refreshTabs = useCallback(() => {
    setTabs((prev) => prev.map((tab) => {
      const d = docs.current.get(tab.path);
      return d ? { ...tab, dirty: isDirty(d) } : tab;
    }));
  }, []);

  useEffect(() => {
    propsRef.current.onDirtyChange(tabs.some((x) => x.dirty), !!tabs.find((x) => x.path === active)?.dirty);
  }, [tabs, active]);

  // ---------- preview ----------

  const previewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewSeq = useRef(0);
  const previewLayout = useRef<{ headings: PreviewHeading[]; height: number }>({ headings: [], height: 0 });
  const anchorCache = useRef<Anchor[] | null>(null);
  /** Line at the top of the editor (document position, pixels into it) the last time it was shown, per file */
  const editorTop = useRef<TopLine | null>(null);
  /** Same, taken just before a side is hidden or shown, put back afterwards */
  const restoreTop = useRef<TopLine | null>(null);
  /** Height of the editor's visible area the last time it was shown (hidden, it is 0) */
  const editorViewport = useRef(0);
  const pendingReveal = useRef<string>('');
  const ignoreEditorScroll = useRef(0);
  const ignorePreviewScroll = useRef(0);

  const renderPreview = useCallback(async (path: string, fromTop: boolean) => {
    const d = docs.current.get(path);
    if (!d?.state) return;
    const seq = ++previewSeq.current;
    try {
      const r = await api.preview(path, d.state.doc.toString());
      if (seq !== previewSeq.current || activeRef.current !== path) return;
      setPreviewError(null);
      preview.current?.render(r.html, fromTop ? 0 : undefined);   // a new tab starts from the top, then follows the editor
      if (pendingReveal.current) { preview.current?.reveal(pendingReveal.current); pendingReveal.current = ''; }
    } catch (e) {
      if (seq === previewSeq.current) setPreviewError(String((e as Error).message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
    }
  }, []);

  const schedulePreview = useCallback((path: string) => {
    if (previewTimer.current) clearTimeout(previewTimer.current);
    previewTimer.current = setTimeout(() => void renderPreview(path, false), PREVIEW_DELAY);
  }, [renderPreview]);

  const getAnchors = () => {
    if (!anchorCache.current && view.current) {
      anchorCache.current = anchors(view.current, previewLayout.current.headings, previewLayout.current.height);
    }
    return anchorCache.current ?? [];
  };

  const syncPreviewToEditor = useCallback(() => {
    const v = view.current;
    // a hidden editor is at 0: the preview stays where it is (it is the one being read)
    if (!v || !propsRef.current.settings.scrollSync || v.scrollDOM.clientHeight === 0) return;
    ignorePreviewScroll.current = Date.now() + 250;
    const d = v.scrollDOM;
    preview.current?.scrollTo(syncScroll(getAnchors(), 'editor', d.scrollTop, { viewport: d.clientHeight, total: d.scrollHeight },
      { viewport: preview.current.viewportHeight() || d.clientHeight }));
  }, []);

  /** Editor hidden: brings the preview to the line where the editor will be when it comes back (`editorTop`, which
   *  follows the preview while the editor is hidden), with the editor's last visible height */
  const previewToEditorTop = useCallback(() => {
    const v = view.current;
    const p = preview.current;
    const saved = editorTop.current;
    if (!v || !p || !propsRef.current.settings.scrollSync) return;
    if (!saved || saved.path !== activeRef.current || saved.pos > v.state.doc.length) return;
    anchorCache.current = null;
    const block = v.lineBlockAt(saved.pos);
    const vh = editorViewport.current || p.viewportHeight();
    ignorePreviewScroll.current = Date.now() + 300;
    p.scrollTo(syncScroll(getAnchors(), 'editor', block.top + Math.min(saved.offset, block.height),
      { viewport: vh, total: v.contentHeight }, { viewport: p.viewportHeight() || vh }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- autosave ----------

  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const save = useCallback(async (path: string): Promise<boolean> => {
    const d = docs.current.get(path);
    if (!d?.state) return true;
    const text = d.state.doc.toString();
    try {
      await api.writeFile(path, { text, eol: d.eol, bom: d.bom });
      d.saved = text;
      d.missing = false;
      d.held = false;
      refreshTabs();
      return true;
    } catch (e) {
      propsRef.current.toast({ kind: 'error', title: t('saveFailed', baseName(path), String((e as Error).message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')) });
      return false;
    }
  }, [refreshTabs, t]);

  /** Save asked by the user (Ctrl+S, "Save"): with conflicts still marked in the text, asks first */
  const saveAsking = useCallback(async (path: string): Promise<boolean> => {
    const n = countConflicts(docs.current.get(path)?.state?.doc.toString() ?? '');
    if (n) {
      const answer = await propsRef.current.ask({
        title: t('saveConflictsTitle'), message: n > 1 ? t('saveConflictsText', baseName(path), n) : t('saveConflictText', baseName(path)),
        buttons: [{ label: t('saveAnyway'), value: 'save' }, { label: t('cancel'), value: 'cancel', primary: true }], cancel: 'cancel',
      });
      if (answer !== 'save') return false;
    }
    return save(path);
  }, [save, t]);

  // ---------- editor ----------

  const openLinkRef = useRef<(url: string) => void>(() => {});
  const formatRef = useRef<() => void>(() => {});

  /** Alt+Shift+F / "Format": fixes what markdownlint can fix by itself (main process, project lint rules). */
  const formatDocument = useCallback(async () => {
    const v = view.current;
    const path = activeRef.current;
    if (!v || !path) return;
    const before = v.state.doc;
    try {
      const next = await api.formatText(path, before.toString());
      if (view.current !== v || activeRef.current !== path || v.state.doc !== before) return;   // changed meanwhile
      nameNext(v, 'actFormat');
      if (!replaceText(v, next)) propsRef.current.toast({ kind: 'info', title: t('formatNothing') });
    } catch (e) {
      propsRef.current.toast({ kind: 'error', title: t('formatFailed', String((e as Error).message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')) });
    }
    v.focus();
  }, [t]);
  formatRef.current = () => void formatDocument();

  /** "Image" button: on an image, edits it; else a new one at the cursor (the selected text as its description). */
  const openImageDialog = useCallback(() => {
    const v = view.current;
    const path = activeRef.current;
    if (!v || !path) return;
    const target = imageAt(v.state);
    const sel = v.state.selection.main;
    const selected = sel.empty ? '' : v.state.sliceDoc(sel.from, sel.to);
    setImageReq({
      file: path, target, editing: !!target,
      initial: target?.spec ?? { src: '', alt: selected.includes('\n') ? '' : selected.trim(), align: 'left', width: '', height: '', caption: '' },
    });
  }, []);

  /** Tells the toolbar whether Undo / Redo have something to do in the open file. */
  const reportHistory = (state: EditorState | null) => {
    propsRef.current.onHistoryChange?.({ undo: !!state && undoDepth(state) > 0, redo: !!state && redoDepth(state) > 0 });
  };

  const onDocChanged = (v: EditorView) => {
    const path = activeRef.current;
    const d = path ? docs.current.get(path) : undefined;
    if (!d) return;
    d.state = v.state;
    reportHistory(v.state);
    anchorCache.current = null;
    refreshTabs();
    if (d.kind === 'md') schedulePreview(d.path);
    if (d.kind === 'svg') {
      if (svgTimer.current) clearTimeout(svgTimer.current);
      svgTimer.current = setTimeout(() => setSvgText(v.state.doc.toString()), PREVIEW_DELAY);
    }
    if (propsRef.current.settings.autosave) {
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
      autosaveTimer.current = setTimeout(() => { if (isDirty(d) && !d.held) void save(d.path); }, AUTOSAVE_DELAY);
    }
  };
  const onDocChangedRef = useRef(onDocChanged);
  onDocChangedRef.current = onDocChanged;
  // YAML files: same editor, without preview, Markdown commands and warnings
  const yamlExt = useMemo(() => yamlExtensions({ onDocChanged: (v) => onDocChangedRef.current(v) }, propsRef.current.lang), []);
  const svgExt = useMemo(() => yamlExtensions({ onDocChanged: (v) => onDocChangedRef.current(v) }, propsRef.current.lang, 'xml'), []);
  const extFor = (kind: DocKind) => (kind === 'yaml' ? yamlExt : kind === 'svg' ? svgExt : extensions);

  const extensions = useMemo(() => [...editorExtensions({
    onDocChanged: (v) => onDocChangedRef.current(v),
    // the editor measured lines it had only estimated: the pairs of headings are computed again at the next sync
    onHeightChanged: () => { anchorCache.current = null; },
    onOpenLink: (url) => openLinkRef.current(url),
    onFormat: () => formatRef.current(),
  }, propsRef.current.lang),
  // warnings of the open file (markdownlint, links), checked by the main process a moment after each change
  ...lintExtension({
    check: async (v) => {
      const path = activeRef.current;
      if (!path || docs.current.get(path)?.kind !== 'md') return null;
      const doc = v.state.doc;
      let found: WarningInfo[];
      try { found = await api.lintText(path, doc.toString()); } catch { return null; }
      if (activeRef.current === path && v.state.doc === doc) propsRef.current.onLiveWarnings?.(path, found);
      return found;
    },
    text: (w) => warningText(propsRef.current.lang, w),
    labels: () => {
      const l = propsRef.current.lang;
      const m = markersOf(activeRef.current);
      return {
        fix: translate(l, 'lintFix'), disable: translate(l, 'lintDisable'),
        fixTip: translate(l, 'lintFixTip'), disableTip: translate(l, 'lintDisableTip', m.start, m.stop),
      };
    },
    markers: () => markersOf(activeRef.current),
  })],
  // eslint-disable-next-line react-hooks/exhaustive-deps
  []);

  useEffect(() => {
    const v = new EditorView({ parent: host.current!, state: EditorState.create({ doc: '', extensions }) });
    view.current = v;
    const onScroll = () => {
      // the line at the top, while the editor is shown (hidden, its scroll position drops to 0)
      if (v.scrollDOM.clientHeight === 0) return;
      editorTop.current = topOf(v, activeRef.current);
      editorViewport.current = v.scrollDOM.clientHeight;
      if (Date.now() < ignoreEditorScroll.current) return;
      syncPreviewToEditor();
    };
    v.scrollDOM.addEventListener('scroll', onScroll, { passive: true });
    const ro = new ResizeObserver(() => { anchorCache.current = null; });
    ro.observe(v.scrollDOM);
    return () => { ro.disconnect(); v.destroy(); view.current = null; };
  }, [extensions, syncPreviewToEditor]);

  /** One font size bigger (1) or smaller (-1) in the editor; 0 = back to the default size */
  const fontStep = (dir: 1 | -1 | 0) => {
    const cur = propsRef.current.settings.editorFontSize;
    const next = dir === 0 ? DEFAULT_SETTINGS.editorFontSize
      : dir > 0 ? FONT_SIZES.find((s) => s > cur) : [...FONT_SIZES].reverse().find((s) => s < cur);
    if (next && next !== cur) propsRef.current.onFontSize(next);
  };
  const fontStepRef = useRef(fontStep);
  fontStepRef.current = fontStep;

  // Ctrl + wheel over the editor: font size (a touchpad sends many small deltas: one step for each notch's worth)
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let sum = 0;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      sum += e.deltaY;
      if (Math.abs(sum) < 50) return;
      fontStepRef.current(sum < 0 ? 1 : -1);
      sum = 0;
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // a new font size changes the height of every line: CodeMirror measures them again
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    requestAnimationFrame(() => { v.requestMeasure(); anchorCache.current = null; });
  }, [settings.editorFontSize]);

  // language of the search panel
  useEffect(() => {
    view.current?.dispatch({ effects: phrasesCompartment.reconfigure(phrasesFor(lang)) });
  }, [lang]);

  // the warnings of the open file are checked again when the configuration, the lint setting or the language change
  useEffect(() => {
    if (view.current) relint(view.current);
  }, [props.workspaces, settings.lint, settings.lintRules, lang]);

  /** Shows a document in the editor (or the image view) and remembers the state of the previous one. */
  const activate = useCallback((path: string | null) => {
    const v = view.current;
    const prev = activeRef.current ? docs.current.get(activeRef.current) : undefined;
    if (v && prev && prev.kind !== 'image') { prev.state = v.state; prev.scrollTop = v.scrollDOM.scrollTop; }
    activeRef.current = path;
    setActive(path);
    propsRef.current.onActiveChange(path);
    const d = path ? docs.current.get(path) : undefined;
    reportHistory(d && d.kind !== 'image' && d.state ? d.state : null);
    if (v && d && d.kind !== 'image' && d.state) {
      v.setState(d.state);
      v.dispatch({ effects: phrasesCompartment.reconfigure(phrasesFor(propsRef.current.lang)) });
      d.state = v.state;
      anchorCache.current = null;
      previewLayout.current = { headings: [], height: 0 };
      const top = d.scrollTop;
      requestAnimationFrame(() => { ignoreEditorScroll.current = Date.now() + 100; v.scrollDOM.scrollTop = top; });
      setPreviewError(null);
      if (d.kind === 'md') void renderPreview(d.path, true);
      if (d.kind === 'svg') setSvgText(d.state.doc.toString());
      const focus = focusNext.current;
      focusNext.current = true;
      if (focus) setTimeout(() => v.focus(), 0);
    }
  }, [renderPreview]);

  const scrollEditorToFrag = (frag: string) => {
    const v = view.current;
    if (!v || !frag) return;
    const key = normalize(frag);
    const h = editorHeadings(v).find((x) => normalize(x.text) === key);
    if (!h) return;
    v.dispatch({ selection: { anchor: h.pos }, effects: EditorView.scrollIntoView(h.pos, { y: 'start', yMargin: 8 }) });
  };

  const open = useCallback(async (path: string, frag = '', focus = true) => {
    const kind = kindOf(path);
    if (!docs.current.has(path)) {
      if (kind !== 'image') {
        const f = await api.readFile(path);
        docs.current.set(path, {
          path, kind, saved: f.text, eol: f.eol, bom: f.bom, scrollTop: 0, stamp: 0,
          state: EditorState.create({ doc: f.text, extensions: extFor(kind) }),
        });
      } else {
        docs.current.set(path, { path, kind, saved: '', eol: 'lf', bom: false, scrollTop: 0, stamp: Date.now() });
      }
      setTabs((prev) => [...prev, { path, kind, dirty: false }]);
    }
    if (frag) pendingReveal.current = frag;
    if (activeRef.current !== path) { focusNext.current = focus; activate(path); }
    else if (frag) { preview.current?.reveal(frag); pendingReveal.current = ''; }
    if (frag && kind === 'md') setTimeout(() => scrollEditorToFrag(frag), 50);
  }, [activate, extensions, yamlExt, svgExt]);

  openLinkRef.current = (url: string) => {
    if (/^(https?:|mailto:)/i.test(url)) { void api.openExternal(url); return; }
    const from = activeRef.current;
    if (!from) return;
    if (url.startsWith('#')) { scrollEditorToFrag(url.slice(1)); preview.current?.reveal(url.slice(1)); return; }
    const target = resolveLink(from, url);
    if (target && (/\.(md|txt)$/i.test(target.path) || IMAGE_EXT.test(target.path))) {
      open(target.path, target.frag).catch((e) => propsRef.current.toast({ kind: 'error', title: String((e as Error).message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '') }));
    }
  };

  /** Save / Don't save / Cancel for files with unsaved changes. */
  const confirmUnsaved = useCallback((names: string[]): Promise<UnsavedChoice> => {
    const many = names.length > 1;
    return propsRef.current.ask({
      title: t('unsavedTitle'),
      message: many ? t('unsavedMany', names.length) : t('unsavedOne', baseName(names[0])),
      items: many ? names : undefined,
      detail: t('unsavedDetail'),
      buttons: [
        { label: t(many ? 'saveAll' : 'save'), value: 'save', primary: true },
        { label: t('dontSave'), value: 'discard' },
        { label: t('cancel'), value: 'cancel' },
      ],
      cancel: 'cancel',
    }) as Promise<UnsavedChoice>;
  }, [t]);

  /** Closes a tab, asking about unsaved changes. */
  const closeTab = useCallback(async (path: string, ask = true) => {
    const d = docs.current.get(path);
    if (!d) return;
    if (ask && isDirty(d)) {
      const choice = await confirmUnsaved([path]);
      if (choice === 'cancel') return;
      if (choice === 'save' && !(await save(path))) return;
    }
    docs.current.delete(path);
    setTabs((prev) => {
      const i = prev.findIndex((x) => x.path === path);
      const next = prev.filter((x) => x.path !== path);
      if (activeRef.current === path) {
        const n = next[Math.min(i, next.length - 1)];
        setTimeout(() => activate(n ? n.path : null), 0);
      }
      return next;
    });
  }, [activate, save, confirmUnsaved]);

  /** Closes several tabs, asking once about those with unsaved changes (unless `ask` is false). */
  const closeMany = useCallback(async (paths: string[], ask = true) => {
    const dirty = !ask ? [] : paths.map((p) => docs.current.get(p)).filter((d): d is Doc => !!d && isDirty(d));
    if (dirty.length) {
      const choice = await confirmUnsaved(dirty.map((d) => d.path));
      if (choice === 'cancel') return;
      if (choice === 'save') for (const d of dirty) if (!(await save(d.path))) return;
    }
    const gone = new Set(paths);
    for (const p of paths) docs.current.delete(p);
    setTabs((prev) => {
      const cur = activeRef.current;
      if (cur && gone.has(cur)) {
        const i = prev.findIndex((x) => x.path === cur);
        const n = prev.slice(i + 1).find((x) => !gone.has(x.path)) ?? prev.slice(0, i).reverse().find((x) => !gone.has(x.path));
        setTimeout(() => activate(n ? n.path : null), 0);
      }
      return prev.filter((x) => !gone.has(x.path));
    });
  }, [activate, save, confirmUnsaved]);


  /** Opens a Markdown file and gives its editor, ready to change */
  /** Opens the file (if needed) and puts the cursor at a line, in the middle of the editor */
  const revealAt = async (rel: string | undefined, line?: number, column?: number) => {
    const v = await editorOf(rel);
    if (!v || !line) return;
    const l = v.state.doc.line(Math.min(Math.max(line, 1), v.state.doc.lines));
    const pos = Math.min(l.from + Math.max((column ?? 1) - 1, 0), l.to);
    v.dispatch({ selection: { anchor: pos }, effects: EditorView.scrollIntoView(pos, { y: 'center' }) });
    setTimeout(() => v.focus(), 0);
  };
  /** Note of the lines brought in from the disk, shown with the mouse over them: why they are yellow, and since when */
  const importedNote = () => t('importedNote', new Date().toLocaleTimeString(propsRef.current.lang, { hour: '2-digit', minute: '2-digit' }));
  /** "Lines 3, 7 and 12" (the first ones, then how many more) */
  const linesText = (lines: number[]) => {
    const shown = lines.slice(0, 6).join(', ');
    return lines.length === 1 ? t('importedLine', lines[0]) : lines.length <= 6 ? t('importedLines', shown) : t('importedLinesMore', shown, lines.length - 6);
  };

  const editorOf = useCallback(async (rel: string | undefined): Promise<EditorView | null> => {
    if (!rel) return null;
    const wasActive = activeRef.current === rel && !!view.current;
    await open(rel);
    if (!wasActive) {
      // a file just opened or switched to: wait until the editor shows it and has restored its scroll position
      // (activate does it on the next frame), else a jump to a line made now would be undone
      const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
      for (let i = 0; i < 30 && !(view.current && activeRef.current === rel && docs.current.get(rel)?.state === view.current.state); i++) await frame();
      await frame();
      await frame();
    }
    return activeRef.current === rel ? view.current : null;
  }, [open]);

  /** Workspaces BindMD is writing into (ownWrite): their changes on disk are not "from another program" */
  const ownWriting = useRef(new Set<number>());
  /** After a write of BindMD: the open files of the workspace without unsaved changes take the text on disk as an edit */
  const takeOwnWrites = useCallback(async (id: number) => {
    for (const d of [...docs.current.values()]) {
      if (splitKey(d.path).ws !== id || !d.state || d.kind === 'image' || isDirty(d)) continue;
      let disk: string;
      try { disk = (await api.readFile(d.path)).text; } catch { continue; }
      const cur = docs.current.get(d.path);
      if (!cur?.state || disk === cur.saved || isDirty(cur)) continue;
      cur.saved = disk;
      if (activeRef.current === d.path && view.current) {
        nameNext(view.current, 'actSettings');
        replaceText(view.current, disk);
        cur.state = view.current.state;
      } else {
        const st = cur.state.update({ effects: nameEffect.of('actSettings') }).state;
        cur.state = st.update({ changes: { from: 0, to: st.doc.length, insert: disk }, userEvent: 'input.format' }).state;
      }
      if (activeRef.current === d.path && d.kind === 'md') schedulePreview(d.path);
    }
    refreshTabs();
  }, [refreshTabs, schedulePreview]);

  useImperativeHandle(ref, () => ({
    open,
    saveActive: async () => (activeRef.current ? saveAsking(activeRef.current) : true),
    dirtyKeys: () => [...docs.current.values()].filter(isDirty).map((d) => d.path),
    saveKeys: async (keys) => {
      let ok = true;
      for (const k of keys) ok = (await save(k)) && ok;
      return ok;
    },
    saveMany: async (keys) => {
      let ok = true;
      for (const k of keys) ok = (await saveAsking(k)) && ok;
      return ok;
    },
    closeKeys: (keys) => { void closeMany(keys, false); },
    openKeys: () => tabsRef.current.map((x) => x.path),
    reveal: (rel, line, column) => revealAt(rel, line, column),
    undo: (steps = 1) => { const v = view.current; if (v && activeRef.current) { for (let i = 0; i < steps && undo(v); i++); v.focus(); } },
    redo: (steps = 1) => { const v = view.current; if (v && activeRef.current) { for (let i = 0; i < steps && redo(v); i++); v.focus(); } },
    historySteps: () => stepNames(view.current && activeRef.current ? view.current.state : null),
    fixWarning: async (w) => {
      const v = await editorOf(w.file);
      if (!v || !w.fix) return false;
      const ok = applyLineFix(v, w.fix);
      if (!ok) propsRef.current.toast({ kind: 'info', title: t('lintStale') });
      setTimeout(() => v.focus(), 0);
      return ok;
    },
    disableWarning: async (w) => {
      const v = await editorOf(w.file);
      if (!v || !w.rule || !w.line) return false;
      const ok = disableRuleAt(v, w.line, w.rule, markersOf(w.file ?? null));
      setTimeout(() => v.focus(), 0);
      return ok;
    },
    dirtyTexts: () => {
      const out: Record<string, string> = {};
      for (const d of docs.current.values()) {
        const state = activeRef.current === d.path && view.current ? view.current.state : d.state;
        if (d.kind === 'image' || !state) continue;
        const text = state.doc.toString();
        if (d.missing || text !== d.saved) out[d.path] = text;
      }
      return out;
    },
    setText: (rel, text) => {
      const d = docs.current.get(rel);
      if (!d?.state) return;
      if (activeRef.current === rel && view.current) {
        replaceText(view.current, text);
        d.state = view.current.state;
      } else {
        d.state = d.state.update({ changes: { from: 0, to: d.state.doc.length, insert: text } }).state;
      }
      refreshTabs();
    },
    ownWrite: async (id, run) => {
      ownWriting.current.add(id);
      try {
        return await run();
      } finally {
        await takeOwnWrites(id);
        ownWriting.current.delete(id);
      }
    },
    filesChanged: async () => {
      // every open file is compared with the disk: few tabs, and Windows does not always report renames precisely
      for (const d of [...docs.current.values()]) {
        if (d.kind === 'image') { d.stamp = Date.now(); continue; }
        if (!d.state) continue;
        if (ownWriting.current.has(splitKey(d.path).ws)) continue;   // BindMD is writing there: takeOwnWrites
        let disk: string;
        try {
          disk = (await api.readFile(d.path)).text;
        } catch {
          if (!d.missing) {
            d.missing = true;
            refreshTabs();
            propsRef.current.toast({ kind: 'warning', title: t('deletedOutside', baseName(d.path)) });
          }
          continue;
        }
        if (d.missing) { d.missing = false; refreshTabs(); }
        if (disk === d.saved) continue;                     // our own save, or no real change
        const name = baseName(d.path);
        /** The lines that arrived from the disk: highlighted in the editor, listed in a message with a jump to them */
        const tellImported = (lines: number[], title: string) => {
          if (!lines.length) return;
          propsRef.current.toast({
            kind: 'warning', title, text: linesText(lines), key: `changed:${d.path}`,
            actions: [{ label: t('importedShow'), run: () => void revealAt(d.path, lines[0], 1) }],
          });
        };
        const replace = (quiet = false) => {
          const current = docs.current.get(d.path);
          if (!current?.state) return;
          const lines = changedLines(current.state.doc.toString(), disk);
          current.saved = disk;
          current.held = false;
          if (activeRef.current === d.path && view.current) {
            // only the lines that differ: cursor and scrolling stay where they are; Ctrl+Z brings the old text back
            nameNext(view.current, 'actReload');
            replaceText(view.current, disk);
            view.current.dispatch({ effects: markImported.of({ lines, note: importedNote() }) });
            current.state = view.current.state;
          } else {
            current.state = withImported(EditorState.create({ doc: disk, extensions: extFor(current.kind) }), lines, importedNote());
          }
          refreshTabs();
          if (activeRef.current === d.path && d.kind === 'md') schedulePreview(d.path);
          // a file without unsaved changes is loaded again without a question, but not without a word
          if (quiet) tellImported(lines, t('importedChanges', name));
        };
        if (!isDirty(d)) replace(true);
        else {
          const labels = (): [string, string] => [t('conflictMine'), t('conflictDisk')];
          // the editor's text and the base when the button is clicked (the user may have written meanwhile)
          const mineNow = () => docs.current.get(d.path)?.state?.doc.toString() ?? '';
          const conflicts = merge3(d.saved, mineNow(), disk, labels()).conflicts;
          const merge = (auto = false) => {
            const cur = docs.current.get(d.path);
            if (!cur?.state) return;
            const mine = mineNow();
            const r = merge3(cur.saved, mine, disk, labels());
            const lines = changedLines(mine, r.text);
            cur.saved = disk;
            cur.held = false;
            // an edit like the others: Ctrl+Z brings the editor's text back
            if (activeRef.current === d.path && view.current) {
              nameNext(view.current, 'actMerge');
              replaceText(view.current, r.text);
              view.current.dispatch({ effects: markImported.of({ lines, note: importedNote() }) });
              cur.state = view.current.state;
              view.current.focus();
            } else {
              const st = cur.state.update({ effects: nameEffect.of('actMerge') }).state;
              cur.state = withImported(st.update({ changes: { from: 0, to: st.doc.length, insert: r.text }, userEvent: 'input.format' }).state, lines, importedNote());
            }
            refreshTabs();
            if (activeRef.current === d.path && d.kind === 'md') schedulePreview(d.path);
            if (auto && !r.conflicts) {
              // autosave: merged and saved without asking (Ctrl+Z brings the editor's text back)
              void save(d.path);
              tellImported(lines, t('mergedAuto', name));
              return;
            }
            propsRef.current.toast({ kind: r.conflicts ? 'error' : 'success', title: r.conflicts > 1 ? t('mergedConflicts', r.conflicts) : r.conflicts ? t('mergedConflict') : t('mergedNoConflicts') });
          };
          // with autosave on, the file looks after itself: what can be merged is merged and saved without a question
          if (!conflicts && propsRef.current.settings.autosave) { merge(true); continue; }
          d.held = true;
          const saveMineAs = async () => {
            const cur = docs.current.get(d.path);
            if (!cur?.state) return;
            const dot = name.lastIndexOf('.');
            const copy = dot > 0 ? t('mineCopyName', name.slice(0, dot), name.slice(dot)) : t('mineCopyName', name, '');
            try {
              const out = await api.saveFileAs(d.path, copy, { text: mineNow(), eol: cur.eol, bom: cur.bom });
              if (!out) return;
              replace();
              propsRef.current.toast({ kind: 'success', title: t('savedMineAs', baseName(out.replace(/\\/g, '/'))), text: out,
                actions: [{ label: t('showInFolder'), run: () => void api.revealFile(out) }] });
            } catch (e) {
              propsRef.current.toast({ kind: 'error', title: t('saveFailed', copy, String((e as Error).message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')) });
            }
          };
          propsRef.current.toast({
            // red when the merge would leave conflicts to solve, orange when it can join everything
            kind: conflicts ? 'error' : 'warning', strong: true, title: t('changedOutside', name), key: `changed:${d.path}`,
            actions: [
              conflicts
                ? { label: t('mergeConflicts', conflicts), title: t('mergeConflictsTip'), run: () => merge() }
                : { label: t('mergeChanges'), title: t('mergeChangesTip'), run: () => merge() },
              { label: t('reloadFromDisk'), title: t('reloadFromDiskTip'), run: () => replace() },
              { label: t('keepMine'), title: t('keepMineTip'), run: () => { d.saved = disk; d.held = false; refreshTabs(); } },
              { label: t('saveMineAs'), title: t('saveMineAsTip'), run: () => void saveMineAs() },
            ],
            dismissTitle: t('changedDismissTip'),
          });
        }
      }
    },
    renamed: (from, to) => {
      const moved = (p: string) => (p === from ? to : p.startsWith(from + '/') ? to + p.slice(from.length) : null);
      const map = new Map<string, Doc>();
      for (const [p, d] of docs.current) {
        const np = moved(p);
        if (np) d.path = np;
        map.set(np ?? p, d);
      }
      docs.current = map;
      setTabs((prev) => prev.map((x) => ({ ...x, path: moved(x.path) ?? x.path })));
      if (activeRef.current) {
        const np = moved(activeRef.current);
        if (np) { activeRef.current = np; setActive(np); propsRef.current.onActiveChange(np); }
      }
    },
    removed: (rel) => {
      for (const p of [...docs.current.keys()]) if (p === rel || p.startsWith(rel + '/')) void closeTab(p, false);
    },
  }), [open, save, closeMany, editorOf, closeTab, refreshTabs, schedulePreview, extensions, yamlExt, t]);

  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;

  // Keyboard: Ctrl+S saves, Ctrl+W closes the tab, Ctrl+Tab next tab
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 's' && !e.shiftKey) { e.preventDefault(); if (activeRef.current) void saveAsking(activeRef.current); }
      else if (k === 'w') { e.preventDefault(); if (activeRef.current) void closeTab(activeRef.current); }
      else if (e.key === 'Tab') {
        e.preventDefault();
        const list = tabsRef.current;
        if (list.length < 2) return;
        // stops at the first and at the last tab
        const i = list.findIndex((x) => x.path === activeRef.current);
        const next = list[i + (e.shiftKey ? -1 : 1)];
        if (next) activate(next.path);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [save, closeTab, activate]);

  // Hidden side for the text files (.txt): the preview starts hidden every time one becomes the active tab, and
  // what is done there does not change the other files, which share one state (hidden preview for a .md is hidden
  // for an .svg too)
  type Pane = 'editor' | 'preview' | null;
  const lastActive = useRef(active);
  const activation = useRef(0);
  if (lastActive.current !== active) { lastActive.current = active; activation.current++; }
  const [txtPane, setTxtPane] = useState<{ at: number; side: Pane }>({ at: -1, side: 'preview' });
  const activeIsTxt = !!active && docs.current.get(active)?.kind === 'md' && /\.txt$/i.test(active);
  const pane: Pane = activeIsTxt ? (txtPane.at === activation.current ? txtPane.side : 'preview') : collapsed;
  const setPane = (side: Pane) => {
    // where the editor is, to put it back after the change (see the effect on `pane`)
    const v = view.current;
    restoreTop.current = v && v.scrollDOM.clientHeight > 0 ? topOf(v, activeRef.current) : editorTop.current;
    if (v && v.scrollDOM.clientHeight > 0) editorViewport.current = v.scrollDOM.clientHeight;
    if (activeIsTxt) setTxtPane({ at: activation.current, side }); else setCollapsed(side);
  };

  // Splitter between editor and preview. Each side stops at its smallest width (editor: its first row of buttons;
  // preview: 20%); dragging on until the side would be 10% of that width hides it in a thin bar. The split of the
  // start of the drag comes back when the side opens again.
  const startResize = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const box = panes.current!.getBoundingClientRect();
    const target = e.currentTarget as HTMLElement;
    const startSplit = split;
    const startCollapsed = pane;
    let state = pane;
    target.classList.add('dragging');
    document.body.classList.add('resizing');
    const move = (ev: MouseEvent) => {
      const w = box.width - SPLITTER_PX;
      const x = ev.clientX - box.left;
      const minP = w * PREVIEW_MIN;
      const minE = Math.min(editorMin, w - minP);
      state = x <= minE * COLLAPSE_AT ? 'editor' : w - x <= minP * COLLAPSE_AT ? 'preview' : null;
      setPane(state);
      if (!state) setSplit(Math.min(w - minP, Math.max(minE, x)) / w);
    };
    const up = () => {
      target.classList.remove('dragging');
      document.body.classList.remove('resizing');
      if (state && !startCollapsed) restoreSplit.current = startSplit;
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };
  /** Buttons of the splitter and of the bars: hide a side, or open the hidden one again */
  const collapse = (side: 'editor' | 'preview') => { restoreSplit.current = split; setPane(side); };
  const expand = () => { setSplit(restoreSplit.current); setPane(null); };
  // A side hidden or shown again: the editor changes width (lines wrap elsewhere) or comes back from display: none
  // (scroll position lost), and the preview comes back at its top. The editor gets back the line it had at the top,
  // then the preview follows it; the scroll events of the change itself are ignored, or they would move the other side.
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    if (pane === 'editor') {
      // editor hidden: the preview, now wider (and maybe zoomed), stays on the line the editor had at the top
      restoreTop.current = null;
      ignorePreviewScroll.current = Date.now() + 500;
      requestAnimationFrame(() => requestAnimationFrame(() => { if (view.current === v) previewToEditorTop(); }));
      return;
    }
    v.requestMeasure();
    const saved = restoreTop.current;
    restoreTop.current = null;
    ignorePreviewScroll.current = Date.now() + 500;
    // two frames: the new width is laid out, then the editor has measured its lines again
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (view.current !== v) return;
      if (saved && saved.path === activeRef.current && saved.pos <= v.state.doc.length) {
        const block = v.lineBlockAt(saved.pos);
        ignoreEditorScroll.current = Date.now() + 300;
        v.scrollDOM.scrollTop = block.top + Math.min(saved.offset, block.height);
      }
      anchorCache.current = null;
      ignorePreviewScroll.current = Date.now() + 300;
      syncPreviewToEditor();
    }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pane]);

  // ---------- tab strip: scrolling (arrows, wheel, position bar), reordering by dragging, menu ----------
  const tabsBox = useRef<HTMLDivElement>(null);
  const [tabScroll, setTabScroll] = useState({ over: false, left: 0, width: 1 });
  const measureTabs = useCallback(() => {
    const el = tabsBox.current;
    if (!el) return;
    const next = { over: el.scrollWidth > el.clientWidth + 1, left: el.scrollLeft / el.scrollWidth, width: el.clientWidth / el.scrollWidth };
    setTabScroll((prev) => (prev.over === next.over && Math.abs(prev.left - next.left) < 1e-4 && Math.abs(prev.width - next.width) < 1e-4 ? prev : next));
  }, []);
  useEffect(() => {
    const el = tabsBox.current;
    if (!el) return;
    const ro = new ResizeObserver(measureTabs);
    ro.observe(el);
    for (const c of el.children) ro.observe(c);
    measureTabs();
    return () => ro.disconnect();
  }, [tabs, measureTabs]);
  // the active tab is always in sight
  useEffect(() => {
    tabsBox.current?.querySelector('.tab.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [active, tabs.length]);
  // the arrows activate the previous / next tab, one at a time
  const activeIndex = tabs.findIndex((x) => x.path === active);
  const stepTab = (dir: 1 | -1) => {
    const next = tabs[activeIndex + dir];
    if (next) activate(next.path);
  };
  const dragged = useRef(false);
  // dragging a tab: a copy follows the pointer, a line shows where it will go, the order changes on release
  const [tabDrag, setTabDrag] = useState<{ path: string; x: number; y: number; mark: number | null } | null>(null);
  const startTabDrag = (e: React.MouseEvent, path: string) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('.tab-close')) return;
    const box = tabsBox.current;
    if (!box) return;
    const x0 = e.clientX;
    let moving = false;
    let at = -1;
    dragged.current = false;
    const move = (ev: MouseEvent) => {
      if (!moving && Math.abs(ev.clientX - x0) < 5) return;
      if (!moving) { moving = true; dragged.current = true; document.body.classList.add('tab-dragging'); }
      // the strip scrolls when the tab is taken to one of its ends
      const r = box.getBoundingClientRect();
      if (ev.clientX < r.left + 24) box.scrollLeft -= 12;
      else if (ev.clientX > r.right - 24) box.scrollLeft += 12;
      // gap between tabs nearest to the pointer
      const els = [...box.querySelectorAll<HTMLElement>('.tab')];
      const rects = els.map((el) => el.getBoundingClientRect());
      const gap = rects.filter((b) => b.left + b.width / 2 < ev.clientX).length;
      const i = els.findIndex((el) => el.dataset.path === path);
      at = gap > i ? gap - 1 : gap;
      const wrap = box.parentElement!.getBoundingClientRect();
      const edge = gap < rects.length ? rects[gap].left : rects[rects.length - 1].right;
      const mark = at === i ? null : Math.min(r.right, Math.max(r.left, edge)) - wrap.left;
      setTabDrag({ path, x: ev.clientX, y: rects[i].bottom + 3, mark });
    };
    const up = () => {
      document.body.classList.remove('tab-dragging');
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      setTabDrag(null);
      if (!moving || at < 0) return;
      setTabs((prev) => {
        const i = prev.findIndex((x) => x.path === path);
        if (i < 0 || i === at) return prev;
        const rest = prev.filter((x) => x.path !== path);
        return [...rest.slice(0, at), prev[i], ...rest.slice(at)];
      });
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };
  const tabMenu = async (path: string) => {
    const list = tabsRef.current;
    const single = !wsOf(path)?.singleFile && /\.(md|txt)$/i.test(path) && !!propsRef.current.onOpenSingle;
    const action = await api.tabMenu(list.length, single);
    if (!action) return;
    if (action === 'openSingle') {
      // the tab closes (asking about unsaved changes), the file opens as a workspace of its own
      const before = docs.current.has(path);
      await closeTab(path);
      if (before && !docs.current.has(path)) propsRef.current.onOpenSingle?.(path);
      return;
    }
    const now = tabsRef.current;
    const paths = action === 'close' ? [path]
      : action === 'closeOthers' ? now.filter((x) => x.path !== path).map((x) => x.path)
        : now.map((x) => x.path);
    await closeMany(paths);
  };

  const activeDoc = active ? docs.current.get(active) : undefined;
  const isMd = activeDoc?.kind === 'md';
  const isSvg = activeDoc?.kind === 'svg';
  // editor and preview side by side (Markdown, SVG); YAML has the editor only
  const both = isMd || isSvg;
  const isText = both || activeDoc?.kind === 'yaml';
  const columns = !both ? '1fr 0 0'
    : pane === 'editor' ? `${BAR_PX}px ${SPLITTER_PX}px 1fr`
      : pane === 'preview' ? `1fr ${SPLITTER_PX}px ${BAR_PX}px`
        // (fractions out of 100: with fractions of 1, when the editor stops at its smallest width the preview's
        // share would be less than 1fr and the grid would leave the rest of the row empty)
        : `minmax(${isMd ? editorMin : SVG_EDITOR_MIN}px, ${split * 100}fr) ${SPLITTER_PX}px minmax(0, ${(1 - split) * 100}fr)`;
  // hide a side: an arrow at the far left of the editor (first in its bar, before Bold) and one at the far right of the
  // preview, borderless, the same arrows as the bars of a hidden side; gone while a side is hidden (its bar opens it)
  const editorArrow = !pane && (
    <button className="pane-arrow" title={t('collapseEditor')} onMouseDown={(e) => e.preventDefault()} onClick={() => collapse('editor')}>
      <IconArrow dir="left" />
    </button>
  );
  const previewArrow = !pane && (
    <button className="pane-arrow preview-arrow" title={t('collapsePreview')} onClick={() => collapse('preview')}><IconArrow dir="right" /></button>
  );
  // tooltip of a tab: its path, with the workspace when several are open
  const tabTitle = (key: string) => {
    const { rel } = splitKey(key);
    const w = wsOf(key);
    return props.workspaces.length > 1 && w ? `${w.title} · ${rel}` : rel;
  };
  // two tabs with the same name: each shows its project (other workspace) or its folder, dimmed
  const tabHint = (key: string) => {
    const name = baseName(key);
    const twins = tabs.filter((x) => x.path !== key && baseName(x.path) === name);
    if (!twins.length) return '';
    const { ws, rel } = splitKey(key);
    if (twins.some((x) => splitKey(x.path).ws !== ws)) return wsOf(key)?.title ?? '';
    return dirOf(rel) || '/';
  };
  const tabIcon = (tab: TabInfo) => (tab.kind === 'md' ? (/\.txt$/i.test(tab.path) ? <IconFile /> : <IconMarkdown />) : tab.kind === 'yaml' ? <IconFile /> : <IconImage />);

  return (
    <div className="editor-area">
      {tabs.length > 0 && (
        <div className={`tabs-bar${tabScroll.over ? ' over' : ''}`}>
          <div className="tabs-wrap">
          <div ref={tabsBox} className="tabs" role="tablist" onScroll={measureTabs}
            onWheel={(e) => { if (tabsBox.current && e.deltaY) tabsBox.current.scrollLeft += e.deltaY; }}>
          {tabs.map((tab) => (
            <div key={tab.path} role="tab" aria-selected={tab.path === active} data-path={tab.path}
              className={`tab${tab.path === active ? ' active' : ''}${tab.dirty ? ' dirty' : ''}${tabDrag?.path === tab.path ? ' drag-source' : ''}`}
              title={tabTitle(tab.path)}
              onMouseDown={(e) => {
                if (e.button === 1) { e.preventDefault(); void closeTab(tab.path); } else startTabDrag(e, tab.path);
              }}
              onContextMenu={(e) => { e.preventDefault(); void tabMenu(tab.path); }}
              onClick={() => { if (dragged.current) { dragged.current = false; return; } activate(tab.path); }}>
              {tabIcon(tab)}
              <span className="tab-name">{baseName(tab.path)}</span>
              {tabHint(tab.path) && <span className="tab-hint">{tabHint(tab.path)}</span>}
              <button className="tab-close" title={tab.dirty ? t('modified') : t('dismiss')}
                onClick={(e) => { e.stopPropagation(); void closeTab(tab.path); }}>
                <span className="dot-dirty" /><IconClose />
              </button>
            </div>
          ))}
          </div>
          {tabDrag?.mark != null && <div className="tab-drop-mark" style={{ left: tabDrag.mark - 1 }} />}
          {/* position of the strip: only a sign, it cannot be dragged */}
          {tabScroll.over && (
            <div className="tabs-track" aria-hidden="true">
              <div className="tabs-thumb" style={{ left: `${tabScroll.left * 100}%`, width: `${tabScroll.width * 100}%` }} />
            </div>
          )}
          </div>
          {tabDrag && (() => {
            const tab = tabs.find((x) => x.path === tabDrag.path);
            return tab && <div className="tab tab-ghost" style={{ left: tabDrag.x, top: tabDrag.y }}>{tabIcon(tab)}<span className="tab-name">{baseName(tab.path)}</span></div>;
          })()}
          {tabScroll.over && (
            <div className="tabs-arrows">
              <button className="btn icon small" title={t('tabsLeft')} disabled={activeIndex <= 0} onClick={() => stepTab(-1)}><IconArrow dir="left" /></button>
              <button className="btn icon small" title={t('tabsRight')} disabled={activeIndex < 0 || activeIndex >= tabs.length - 1} onClick={() => stepTab(1)}><IconArrow dir="right" /></button>
            </div>
          )}
        </div>
      )}
      <div ref={panes} className="panes" style={{ gridTemplateColumns: columns, display: isText ? 'grid' : 'none' }}>
        <div className={`editor-col${both && pane === 'editor' ? ' collapsed' : ''}`}>
          {both && pane === 'editor' && (
            <button className="pane-bar" title={t('expandEditor')} onClick={expand}><IconArrow dir="right" /><span>{t('paneEditor')}</span></button>
          )}
          {isMd && <FormatBar view={() => view.current} onFormat={formatDocument} onImage={openImageDialog} markers={() => markersOf(activeRef.current)}
            onMinWidth={setEditorMin} lead={editorArrow || null} />}
          {isSvg && <div className="format-bar svg-bar">{editorArrow}<span className="svg-label">SVG</span></div>}
          <div ref={host} className="editor-host" style={{ ['--editor-font-size' as string]: `${settings.editorFontSize}px` }}
            onKeyDown={(e) => {
              if (!e.ctrlKey || e.altKey) return;
              const dir = e.key === '+' || e.key === '=' || e.code === 'NumpadAdd' ? 1
                : e.key === '-' || e.code === 'NumpadSubtract' ? -1 : e.key === '0' || e.code === 'Numpad0' ? 0 : null;
              if (dir === null) return;
              e.preventDefault();
              fontStep(dir);
            }} />
        </div>
        <div className="splitter" onMouseDown={startResize} onDoubleClick={() => { setPane(null); setSplit(0.5); }}
          style={both ? undefined : { display: 'none' }} />
        <div className={`preview-host${pane === 'preview' ? ' collapsed' : ''}${isSvg ? ' svg' : ''}`}
          style={both ? { ['--scrollbar' as string]: `${isSvg ? 0 : scrollbarWidth()}px` } : { display: 'none' }}>
          {pane === 'preview' && (
            <button className="pane-bar" title={t('expandPreview')} onClick={expand}><IconArrow dir="left" /><span>{t('panePreview')}</span></button>
          )}
          {previewArrow}
          {isSvg && <div className="svg-preview"><img src={svgUrl(svgText)} alt={activeDoc?.path} /></div>}
          <Preview ref={preview} dark={dark} mono={!settings.previewCodeColors} pageWidth={wsOf(active)?.pageWidthPx ?? 700}
            zoom={props.previewZoom} onZoom={props.onZoomChange}
            onLayout={(headings, height) => {
              previewLayout.current = { headings, height };
              anchorCache.current = null;
              // new layout (text changed, zoom, width): the preview goes back to the shared reading position
              if (view.current && view.current.scrollDOM.clientHeight === 0) previewToEditorTop();
              else syncPreviewToEditor();
            }}
            onScroll={(top) => {
              const v = view.current;
              if (!v || !propsRef.current.settings.scrollSync || Date.now() < ignorePreviewScroll.current) return;
              const eh = v.scrollDOM.clientHeight || editorViewport.current;
              const ph = preview.current?.viewportHeight() || eh;
              const target = syncScroll(getAnchors(), 'preview', top, { viewport: ph, total: previewLayout.current.height },
                { viewport: eh });
              if (v.scrollDOM.clientHeight === 0) {
                // editor hidden: it can't scroll, so remember where it has to be when it comes back
                const block = v.lineBlockAtHeight(target);
                editorTop.current = { path: activeRef.current, pos: block.from, offset: target - block.top };
                return;
              }
              ignoreEditorScroll.current = Date.now() + 250;
              v.scrollDOM.scrollTop = target;
            }}
            onOpen={(file, frag) => openLinkRef.current('/' + file + (frag ? '#' + frag : ''))}
            onExternal={(url) => void api.openExternal(url)}
            onTask={(index, checked) => {
              const v = view.current;
              if (!v) return;
              nameNext(v, 'actTask');
              toggleTask(v, index, checked, wsOf(activeRef.current)?.excludeZone ?? { start: '', stop: '' });
            }} />
          {previewError && <div className="preview-error">{t('previewError', previewError)}</div>}
        </div>
      </div>
      {activeDoc?.kind === 'image' && (
        <div className="file-view">
          <h2>{baseName(activeDoc.path)}</h2>
          <div className="path">{t('imageFile')} · {activeDoc.path}</div>
          <img src={`bmd://workspace/${activeDoc.path.split('/').map(encodeURIComponent).join('/')}?v=${activeDoc.stamp}`} alt={activeDoc.path} />
        </div>
      )}
      {!activeDoc && <div className="empty">{t('selectFile')}</div>}
      {imageReq && (
        <ImageDialog req={imageReq}
          onSubmit={(spec) => {
            if (view.current && activeRef.current === imageReq.file) { nameNext(view.current, 'actImage'); insertImage(view.current, spec, imageReq.target, markersOf(imageReq.file)); }
          }}
          onClose={() => { setImageReq(null); view.current?.focus(); }} />
      )}
    </div>
  );
});

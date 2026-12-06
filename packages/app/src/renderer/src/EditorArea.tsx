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
import { anchors, editorHeadings, mapPosition, normalize, type Anchor, type PreviewHeading } from './editor/sync';
import { IconClose, IconFile, IconImage, IconMarkdown } from './icons';
import { useT } from './i18n';
import { Preview, type PreviewHandle } from './Preview';
import { FormatBar } from './FormatBar';
import { replaceText, toggleTask } from './editor/formatting';
import { applyLineFix, disableRuleAt, lintExtension, relint } from './editor/lint';
import { imageAt, insertImage, type ImageTarget } from './editor/images';
import { ImageDialog, type ImageRequest } from './ImageDialog';

const api = window.bindmd;
const PREVIEW_DELAY = 300;
const AUTOSAVE_DELAY = 1000;
const IMAGE_EXT = /\.(png|jpe?g|gif|svg|webp)$/i;
const YAML_EXT = /\.ya?ml$/i;

type DocKind = 'md' | 'yaml' | 'image';
const kindOf = (path: string): DocKind => (IMAGE_EXT.test(path) ? 'image' : YAML_EXT.test(path) ? 'yaml' : 'md');

export interface Toast {
  kind: 'success' | 'error' | 'info';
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

export interface EditorAreaHandle {
  open(rel: string, frag?: string): Promise<void>;
  /** Saves every modified file; false if one could not be saved */
  saveAll(): Promise<boolean>;
  /** Handles unsaved changes before closing everything: false if the user cancels */
  confirmCloseAll(): Promise<boolean>;
  filesChanged(paths: string[]): Promise<void>;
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
  /** Undo / Redo in the open file (toolbar buttons, as Ctrl+Z / Ctrl+Y) */
  undo(): void;
  redo(): void;
}

interface Props {
  ws: WorkspaceInfo;
  settings: AppSettings;
  lang: Language;
  dark: boolean;
  toast: (t: Toast) => void;
  onActiveChange: (rel: string | null) => void;
  onDirtyChange: (dirty: boolean) => void;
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
  /** Version of an image, so that the view reloads it when it changes on disk */
  stamp: number;
}

interface TabInfo { path: string; kind: DocKind; dirty: boolean }

const baseName = (p: string) => p.split('/').pop() ?? p;
const dirOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');

/** Resolves a link written in `file` to a path relative to the root, or null when it leaves the root. */
function resolveLink(file: string, url: string): { path: string; frag: string } | null {
  const [rawPath, frag = ''] = url.split('#');
  let path: string;
  try { path = decodeURIComponent(rawPath); } catch { path = rawPath; }
  const parts = (path.startsWith('/') ? path : `${dirOf(file)}/${path}`).split('/');
  const out: string[] = [];
  for (const seg of parts) {
    if (!seg || seg === '.') continue;
    if (seg === '..') { if (!out.length) return null; out.pop(); } else out.push(seg);
  }
  return { path: out.join('/'), frag };
}

const isDirty = (d: Doc) => d.kind !== 'image' && !!d.state && (d.missing || d.state.doc.toString() !== d.saved);

export const EditorArea = forwardRef<EditorAreaHandle, Props>(function EditorArea(props, ref) {
  const t = useT();
  const { ws, settings, lang, dark, toast } = props;
  const docs = useRef(new Map<string, Doc>());
  const [tabs, setTabs] = useState<TabInfo[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const activeRef = useRef<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [split, setSplit] = useState(0.5);
  // "Image" dialog: the request and the image of the text being edited (null: a new one at the cursor)
  const [imageReq, setImageReq] = useState<(ImageRequest & { target: ImageTarget | null }) | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const panes = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const preview = useRef<PreviewHandle>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  // ---------- tabs and dirty state ----------

  const refreshTabs = useCallback(() => {
    setTabs((prev) => prev.map((tab) => {
      const d = docs.current.get(tab.path);
      return d ? { ...tab, dirty: isDirty(d) } : tab;
    }));
  }, []);

  useEffect(() => {
    propsRef.current.onDirtyChange(tabs.some((x) => x.dirty));
  }, [tabs]);

  // ---------- preview ----------

  const previewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewSeq = useRef(0);
  const previewLayout = useRef<{ headings: PreviewHeading[]; height: number }>({ headings: [], height: 0 });
  const anchorCache = useRef<Anchor[] | null>(null);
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
    if (!v || !propsRef.current.settings.scrollSync) return;
    ignorePreviewScroll.current = Date.now() + 250;
    preview.current?.scrollTo(mapPosition(getAnchors(), v.scrollDOM.scrollTop, 'editor'));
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
      refreshTabs();
      return true;
    } catch (e) {
      propsRef.current.toast({ kind: 'error', title: t('saveFailed', baseName(path), String((e as Error).message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')) });
      return false;
    }
  }, [refreshTabs, t]);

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
    if (propsRef.current.settings.autosave) {
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
      autosaveTimer.current = setTimeout(() => { if (isDirty(d)) void save(d.path); }, AUTOSAVE_DELAY);
    }
  };
  const onDocChangedRef = useRef(onDocChanged);
  onDocChangedRef.current = onDocChanged;
  // YAML files: same editor, without preview, Markdown commands and warnings
  const yamlExt = useMemo(() => yamlExtensions({ onDocChanged: (v) => onDocChangedRef.current(v) }, propsRef.current.lang), []);
  const extFor = (kind: DocKind) => (kind === 'yaml' ? yamlExt : extensions);

  const extensions = useMemo(() => [...editorExtensions({
    onDocChanged: (v) => onDocChangedRef.current(v),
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
      const { lang: l, ws: w } = propsRef.current;
      return {
        fix: translate(l, 'lintFix'), disable: translate(l, 'lintDisable'),
        fixTip: translate(l, 'lintFixTip'), disableTip: translate(l, 'lintDisableTip', w.lintMarkers.start, w.lintMarkers.stop),
      };
    },
    markers: () => propsRef.current.ws.lintMarkers,
  })],
  // eslint-disable-next-line react-hooks/exhaustive-deps
  []);

  useEffect(() => {
    const v = new EditorView({ parent: host.current!, state: EditorState.create({ doc: '', extensions }) });
    view.current = v;
    const onScroll = () => {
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
  }, [ws, settings.lint, settings.lintRules, lang]);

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
      setTimeout(() => v.focus(), 0);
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

  const open = useCallback(async (path: string, frag = '') => {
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
    if (activeRef.current !== path) activate(path);
    else if (frag) { preview.current?.reveal(frag); pendingReveal.current = ''; }
    if (frag && kind === 'md') setTimeout(() => scrollEditorToFrag(frag), 50);
  }, [activate, extensions, yamlExt]);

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

  const saveAll = useCallback(async () => {
    let ok = true;
    for (const d of docs.current.values()) if (isDirty(d)) ok = (await save(d.path)) && ok;
    return ok;
  }, [save]);

  /** Opens a Markdown file and gives its editor, ready to change */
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

  useImperativeHandle(ref, () => ({
    open,
    saveAll,
    reveal: async (rel, line, column) => {
      const v = await editorOf(rel);
      if (!v || !line) return;
      const l = v.state.doc.line(Math.min(Math.max(line, 1), v.state.doc.lines));
      const pos = Math.min(l.from + Math.max((column ?? 1) - 1, 0), l.to);
      v.dispatch({ selection: { anchor: pos }, effects: EditorView.scrollIntoView(pos, { y: 'center' }) });
      setTimeout(() => v.focus(), 0);
    },
    undo: () => { const v = view.current; if (v && activeRef.current) { undo(v); v.focus(); } },
    redo: () => { const v = view.current; if (v && activeRef.current) { redo(v); v.focus(); } },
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
      const ok = disableRuleAt(v, w.line, w.rule, propsRef.current.ws.lintMarkers);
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
    confirmCloseAll: async () => {
      const dirty = [...docs.current.values()].filter(isDirty);
      if (!dirty.length) return true;
      const choice = await confirmUnsaved(dirty.map((d) => d.path));
      if (choice === 'cancel') return false;
      if (choice === 'save') return saveAll();
      return true;
    },
    filesChanged: async () => {
      // every open file is compared with the disk: few tabs, and Windows does not always report renames precisely
      for (const d of [...docs.current.values()]) {
        if (d.kind === 'image') { d.stamp = Date.now(); continue; }
        if (!d.state) continue;
        let disk: string;
        try {
          disk = (await api.readFile(d.path)).text;
        } catch {
          if (!d.missing) {
            d.missing = true;
            refreshTabs();
            propsRef.current.toast({ kind: 'info', title: t('deletedOutside', baseName(d.path)) });
          }
          continue;
        }
        if (d.missing) { d.missing = false; refreshTabs(); }
        if (disk === d.saved) continue;                     // our own save, or no real change
        const replace = () => {
          const current = docs.current.get(d.path);
          if (!current?.state) return;
          current.saved = disk;
          if (activeRef.current === d.path && view.current) {
            view.current.dispatch({ changes: { from: 0, to: view.current.state.doc.length, insert: disk } });
            current.state = view.current.state;
          } else {
            current.state = EditorState.create({ doc: disk, extensions: extFor(current.kind) });
          }
          refreshTabs();
          if (activeRef.current === d.path && d.kind === 'md') schedulePreview(d.path);
        };
        if (!isDirty(d)) replace();
        else {
          const name = baseName(d.path);
          propsRef.current.toast({
            kind: 'info', sticky: true, title: t('changedOutside', name), key: `changed:${d.path}`,
            actions: [
              { label: t('reloadFromDisk'), title: t('reloadFromDiskTip'), run: replace },
              { label: t('keepMine'), title: t('keepMineTip'), run: () => { d.saved = disk; refreshTabs(); } },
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
  }), [open, saveAll, editorOf, confirmUnsaved, closeTab, refreshTabs, schedulePreview, extensions, yamlExt, t]);

  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;

  // Keyboard: Ctrl+S saves, Ctrl+W closes the tab, Ctrl+Tab next tab
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 's' && !e.shiftKey) { e.preventDefault(); if (activeRef.current) void save(activeRef.current); }
      else if (k === 'w') { e.preventDefault(); if (activeRef.current) void closeTab(activeRef.current); }
      else if (e.key === 'Tab') {
        e.preventDefault();
        const list = tabsRef.current;
        if (list.length < 2) return;
        const i = list.findIndex((x) => x.path === activeRef.current);
        activate(list[(i + (e.shiftKey ? -1 : 1) + list.length) % list.length].path);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [save, closeTab, activate]);

  // Splitter between editor and preview
  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const box = panes.current!.getBoundingClientRect();
    const target = e.currentTarget as HTMLElement;
    target.classList.add('dragging');
    document.body.classList.add('resizing');
    const move = (ev: MouseEvent) => setSplit(Math.min(0.8, Math.max(0.2, (ev.clientX - box.left) / box.width)));
    const up = () => {
      target.classList.remove('dragging');
      document.body.classList.remove('resizing');
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  const activeDoc = active ? docs.current.get(active) : undefined;
  const isMd = activeDoc?.kind === 'md';
  const isText = isMd || activeDoc?.kind === 'yaml';

  return (
    <div className="editor-area">
      {tabs.length > 0 && (
        <div className="tabs" role="tablist">
          {tabs.map((tab) => (
            <div key={tab.path} role="tab" aria-selected={tab.path === active}
              className={`tab${tab.path === active ? ' active' : ''}${tab.dirty ? ' dirty' : ''}`}
              title={tab.path}
              onMouseDown={(e) => { if (e.button === 1) { e.preventDefault(); void closeTab(tab.path); } }}
              onClick={() => activate(tab.path)}>
              {tab.kind === 'md' ? (/\.txt$/i.test(tab.path) ? <IconFile /> : <IconMarkdown />) : tab.kind === 'yaml' ? <IconFile /> : <IconImage />}
              <span className="tab-name">{baseName(tab.path)}</span>
              <button className="tab-close" title={tab.dirty ? t('modified') : t('dismiss')}
                onClick={(e) => { e.stopPropagation(); void closeTab(tab.path); }}>
                <span className="dot-dirty" /><IconClose />
              </button>
            </div>
          ))}
        </div>
      )}
      <div ref={panes} className="panes" style={{ gridTemplateColumns: isMd ? `${split}fr 4px ${1 - split}fr` : '1fr 0 0', display: isText ? 'grid' : 'none' }}>
        <div className="editor-col">
          {isMd && <FormatBar view={() => view.current} onFormat={formatDocument} onImage={openImageDialog} markers={() => propsRef.current.ws.lintMarkers} />}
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
        <div className="splitter" onMouseDown={startResize} style={isMd ? undefined : { display: 'none' }} />
        <div className="preview-host" style={isMd ? undefined : { display: 'none' }}>
          <Preview ref={preview} dark={dark} mono={!settings.previewCodeColors} pageWidth={ws.pageWidthPx}
            zoom={props.previewZoom} onZoom={props.onZoomChange}
            onLayout={(headings, height) => {
              previewLayout.current = { headings, height };
              anchorCache.current = null;
              syncPreviewToEditor();
            }}
            onScroll={(top) => {
              const v = view.current;
              if (!v || !propsRef.current.settings.scrollSync || Date.now() < ignorePreviewScroll.current) return;
              ignoreEditorScroll.current = Date.now() + 250;
              v.scrollDOM.scrollTop = mapPosition(getAnchors(), top, 'preview');
            }}
            onOpen={(file, frag) => openLinkRef.current('/' + file + (frag ? '#' + frag : ''))}
            onExternal={(url) => void api.openExternal(url)}
            onTask={(index, checked) => { if (view.current) toggleTask(view.current, index, checked, propsRef.current.ws.excludeZone); }} />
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
          onSubmit={(spec) => { if (view.current && activeRef.current === imageReq.file) insertImage(view.current, spec, imageReq.target, propsRef.current.ws.lintMarkers); }}
          onClose={() => { setImageReq(null); view.current?.focus(); }} />
      )}
    </div>
  );
});

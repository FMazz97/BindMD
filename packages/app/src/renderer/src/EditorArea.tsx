// Tabs, Markdown editor and live preview of the open workspace.
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import type { AppSettings, Language, WorkspaceInfo } from '../../shared/types';
import { editorExtensions, phrasesCompartment, phrasesFor } from './editor/extensions';
import { anchors, editorHeadings, mapPosition, normalize, type Anchor, type PreviewHeading } from './editor/sync';
import { IconClose, IconImage, IconMarkdown } from './icons';
import { useT } from './i18n';
import { Preview, type PreviewHandle } from './Preview';
import { FormatBar } from './FormatBar';
import { replaceText, toggleTask } from './editor/formatting';

const api = window.bindmd;
const PREVIEW_DELAY = 300;
const AUTOSAVE_DELAY = 1000;
const IMAGE_EXT = /\.(png|jpe?g|gif|svg|webp|bmp)$/i;

export interface Toast {
  kind: 'success' | 'error' | 'info';
  title: string;
  text?: string;
  actions?: { label: string; run: () => void }[];
  sticky?: boolean;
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
}

interface Props {
  ws: WorkspaceInfo;
  settings: AppSettings;
  lang: Language;
  dark: boolean;
  toast: (t: Toast) => void;
  onActiveChange: (rel: string | null) => void;
  onDirtyChange: (dirty: boolean) => void;
  onZoomChange: (zoom: number) => void;
}

interface Doc {
  path: string;
  kind: 'md' | 'image';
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

interface TabInfo { path: string; kind: 'md' | 'image'; dirty: boolean }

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

const isDirty = (d: Doc) => d.kind === 'md' && !!d.state && (d.missing || d.state.doc.toString() !== d.saved);

export const EditorArea = forwardRef<EditorAreaHandle, Props>(function EditorArea(props, ref) {
  const t = useT();
  const { ws, settings, lang, dark, toast } = props;
  const docs = useRef(new Map<string, Doc>());
  const [tabs, setTabs] = useState<TabInfo[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const activeRef = useRef<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [split, setSplit] = useState(0.5);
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

  const extensions = useMemo(() => editorExtensions({
    onDocChanged: (v) => {
      const path = activeRef.current;
      const d = path ? docs.current.get(path) : undefined;
      if (!d) return;
      d.state = v.state;
      anchorCache.current = null;
      refreshTabs();
      schedulePreview(d.path);
      if (propsRef.current.settings.autosave) {
        if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
        autosaveTimer.current = setTimeout(() => { if (isDirty(d)) void save(d.path); }, AUTOSAVE_DELAY);
      }
    },
    onOpenLink: (url) => openLinkRef.current(url),
    onFormat: () => formatRef.current(),
  }, propsRef.current.lang),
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

  /** Shows a document in the editor (or the image view) and remembers the state of the previous one. */
  const activate = useCallback((path: string | null) => {
    const v = view.current;
    const prev = activeRef.current ? docs.current.get(activeRef.current) : undefined;
    if (v && prev?.kind === 'md') { prev.state = v.state; prev.scrollTop = v.scrollDOM.scrollTop; }
    activeRef.current = path;
    setActive(path);
    propsRef.current.onActiveChange(path);
    const d = path ? docs.current.get(path) : undefined;
    if (v && d?.kind === 'md' && d.state) {
      v.setState(d.state);
      v.dispatch({ effects: phrasesCompartment.reconfigure(phrasesFor(propsRef.current.lang)) });
      d.state = v.state;
      anchorCache.current = null;
      previewLayout.current = { headings: [], height: 0 };
      const top = d.scrollTop;
      requestAnimationFrame(() => { ignoreEditorScroll.current = Date.now() + 100; v.scrollDOM.scrollTop = top; });
      setPreviewError(null);
      void renderPreview(d.path, true);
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
    const kind: 'md' | 'image' = IMAGE_EXT.test(path) ? 'image' : 'md';
    if (!docs.current.has(path)) {
      if (kind === 'md') {
        const f = await api.readFile(path);
        docs.current.set(path, {
          path, kind, saved: f.text, eol: f.eol, bom: f.bom, scrollTop: 0, stamp: 0,
          state: EditorState.create({ doc: f.text, extensions }),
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
  }, [activate, extensions]);

  openLinkRef.current = (url: string) => {
    if (/^(https?:|mailto:)/i.test(url)) { void api.openExternal(url); return; }
    const from = activeRef.current;
    if (!from) return;
    if (url.startsWith('#')) { scrollEditorToFrag(url.slice(1)); preview.current?.reveal(url.slice(1)); return; }
    const target = resolveLink(from, url);
    if (target && (/\.md$/i.test(target.path) || IMAGE_EXT.test(target.path))) {
      open(target.path, target.frag).catch((e) => propsRef.current.toast({ kind: 'error', title: String((e as Error).message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '') }));
    }
  };

  /** Closes a tab, asking about unsaved changes. */
  const closeTab = useCallback(async (path: string, ask = true) => {
    const d = docs.current.get(path);
    if (!d) return;
    if (ask && isDirty(d)) {
      const choice = await api.confirmUnsaved([baseName(path)]);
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
  }, [activate, save]);

  const saveAll = useCallback(async () => {
    let ok = true;
    for (const d of docs.current.values()) if (isDirty(d)) ok = (await save(d.path)) && ok;
    return ok;
  }, [save]);

  useImperativeHandle(ref, () => ({
    open,
    saveAll,
    confirmCloseAll: async () => {
      const dirty = [...docs.current.values()].filter(isDirty);
      if (!dirty.length) return true;
      const choice = await api.confirmUnsaved(dirty.map((d) => d.path));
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
            current.state = EditorState.create({ doc: disk, extensions });
          }
          refreshTabs();
          if (activeRef.current === d.path) schedulePreview(d.path);
        };
        if (!isDirty(d)) replace();
        else {
          const name = baseName(d.path);
          propsRef.current.toast({
            kind: 'info', sticky: true, title: t('changedOutside', name),
            actions: [
              { label: t('reloadFromDisk'), run: replace },
              { label: t('keepMine'), run: () => { d.saved = disk; refreshTabs(); } },
            ],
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
  }), [open, saveAll, closeTab, refreshTabs, schedulePreview, extensions, t]);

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
              {tab.kind === 'md' ? <IconMarkdown /> : <IconImage />}
              <span className="tab-name">{baseName(tab.path)}</span>
              <button className="tab-close" title={tab.dirty ? t('modified') : t('dismiss')}
                onClick={(e) => { e.stopPropagation(); void closeTab(tab.path); }}>
                <span className="dot-dirty" /><IconClose />
              </button>
            </div>
          ))}
        </div>
      )}
      <div ref={panes} className="panes" style={{ gridTemplateColumns: `${split}fr 4px ${1 - split}fr`, display: isMd ? 'grid' : 'none' }}>
        <div className="editor-col">
          <FormatBar view={() => view.current} onFormat={formatDocument} />
          <div ref={host} className="editor-host" style={{ ['--editor-font-size' as string]: `${settings.editorFontSize}px` }} />
        </div>
        <div className="splitter" onMouseDown={startResize} />
        <div className="preview-host">
          <Preview ref={preview} dark={dark} mono={!settings.previewCodeColors} pageWidth={ws.pageWidthPx}
            zoom={settings.previewZoom} onZoom={props.onZoomChange}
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
    </div>
  );
});

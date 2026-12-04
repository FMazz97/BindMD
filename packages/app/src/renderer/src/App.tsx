import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppSettings, ExportOutcome, ExportStage, Language, SystemInfo, TreeNode, WarningInfo, WorkspaceInfo,
} from '../../shared/types';
import { EditorArea, type EditorAreaHandle, type Toast as ToastInput } from './EditorArea';
import { PromptDialog, type PromptRequest } from './PromptDialog';
import { t as translate } from '../../shared/i18n';
import {
  IconAlert, IconCheck, IconClose, IconFolder, IconGear, IconMarkdown, IconPdf, IconReload, IconSave,
} from './icons';
import { LanguageContext } from './i18n';
import { SettingsDialog } from './SettingsDialog';
import { allDirs, countNodes, Tree } from './Tree';

const api = window.bindmd;
const STAGES: ExportStage[] = ['pandoc', 'layout', 'pages', 'final', 'overlay'];
/** Trees up to this size open fully expanded */
const EXPAND_ALL_LIMIT = 300;

interface Toast extends ToastInput { id: number }

/** Message of an error coming from the main process, without Electron's prefix. */
const errorText = (e: unknown) => String((e as Error)?.message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
const dirOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
const baseName = (p: string) => p.split('/').pop() ?? p;

export function App() {
  const [system, setSystem] = useState<SystemInfo | null>(null);
  const [systemDark, setSystemDark] = useState(false);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [ws, setWs] = useState<WorkspaceInfo | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [activePath, setActivePath] = useState<string | null>(null);
  const [prompt, setPrompt] = useState<PromptRequest | null>(null);
  const [dirty, setDirty] = useState(false);
  const editor = useRef<EditorAreaHandle>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [exportStage, setExportStage] = useState<ExportStage | 'start' | null>(null);
  const [exportWarnings, setExportWarnings] = useState<WarningInfo[] | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [showSettings, setShowSettings] = useState(false);
  const [warningsOpen, setWarningsOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(280);
  const wsRef = useRef<WorkspaceInfo | null>(null);

  const lang: Language = !settings || !system ? 'en' : settings.language === 'system' ? system.language : settings.language;
  const t = useCallback((key: Parameters<typeof translate>[1], ...a: (string | number)[]) => translate(lang, key, ...a), [lang]);
  const theme = !settings || settings.theme === 'system' ? (systemDark ? 'dark' : 'light') : settings.theme;

  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => {
    const file = activePath ? ` · ${baseName(activePath)}` : '';
    document.title = ws ? `${dirty ? '● ' : ''}${ws.title}${file} — BindMD` : 'BindMD';
  }, [ws, activePath, dirty]);

  const toast = useCallback((x: ToastInput) => {
    const id = Date.now() + Math.random();
    setToasts((all) => [...all, { ...x, id }]);
    if (!x.sticky && x.kind !== 'error') setTimeout(() => setToasts((all) => all.filter((y) => y.id !== id)), 10000);
  }, []);
  const dismiss = (id: number) => setToasts((all) => all.filter((y) => y.id !== id));

  /** Shows a workspace, keeping the expanded folders and the selection when it is the same one. */
  const showWorkspace = useCallback((next: WorkspaceInfo) => {
    const prev = wsRef.current;
    const same = prev?.root === next.root && prev.singleFile === next.singleFile;
    wsRef.current = next;
    setWs(next);
    if (!same) {
      setExportWarnings(null);
      setExpanded(new Set(countNodes(next.tree) <= EXPAND_ALL_LIMIT ? allDirs(next.tree) : []));
      setActivePath(null);
      // the first file of the PDF opens by itself (README.md, or the single file)
      const first = next.files[0];
      if (first) setTimeout(() => void editor.current?.open(first).catch(() => {}), 0);
    }
    void api.getSettings().then(setSettings); // the recent list changed in the main process
  }, []);

  const openError = useCallback((path: string, message: string) => {
    toast({ kind: 'error', title: translate(lang, 'openError', path, message) });
  }, [lang, toast]);

  /** Handles unsaved changes before leaving the workspace: false if the user cancels. */
  const guard = useCallback(async () => (editor.current ? editor.current.confirmCloseAll() : true), []);

  // Start: system information, settings, workspace from the command line, events from the main process
  useEffect(() => {
    void Promise.all([api.system(), api.getSettings()]).then(([sys, s]) => {
      setSystem(sys);
      setSystemDark(sys.dark);
      setSettings(s);
    });
    void api.startup().then((st) => {
      if (st.ws) showWorkspace(st.ws);
      else if (st.error) openError(st.error.path, st.error.message);
    });
    const offs = [
      api.onWorkspace(showWorkspace),
      api.onSystemTheme(setSystemDark),
      api.onExportProgress((stage) => setExportStage(stage)),
    ];
    return () => offs.forEach((off) => off());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = useCallback(async (p: () => Promise<WorkspaceInfo | null>, path?: string, check = true) => {
    if (check && !(await guard())) return;
    try {
      const next = await p();
      if (next) showWorkspace(next);
    } catch (e) {
      openError(path ?? '', errorText(e));
    }
  }, [showWorkspace, openError, guard]);

  const openFile = useCallback(() => run(() => api.openDialog('file')), [run]);
  const openFolder = useCallback(() => run(() => api.openDialog('folder')), [run]);
  const openPath = useCallback((path: string, asProject?: boolean) => run(() => api.openPath(path, asProject), path), [run]);
  const reload = useCallback(() => run(() => api.reload(), undefined, false), [run]);
  const close = useCallback(async () => {
    if (!(await guard())) return;
    void api.close();
    wsRef.current = null;
    setWs(null);
    setActivePath(null);
    setExportWarnings(null);
  }, [guard]);

  // Files opened from outside (second instance), changes on disk, closing the window
  useEffect(() => api.onOpenRequest((path, asProject) => void openPath(path, asProject)), [openPath]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const all = new Set<string>();
    return api.onFilesChanged((paths) => {
      paths.forEach((p) => all.add(p));
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const list = [...all];
        all.clear();
        void api.reload().then((next) => { if (next) showWorkspace(next); }).catch(() => {});
        void editor.current?.filesChanged(list);
      }, 200);
    });
  }, [showWorkspace]);
  useEffect(() => api.onCloseRequest(async () => { if (await guard()) api.closeWindow(); }), [guard]);

  // ---------- Tree: open, context menu (new file, new folder, rename, delete) ----------

  const openInEditor = useCallback((rel: string) => {
    editor.current?.open(rel).catch((e) => toast({ kind: 'error', title: errorText(e) }));
  }, [toast]);

  const treeMenu = useCallback(async (node: TreeNode | null) => {
    const current = wsRef.current;
    if (!current || current.singleFile) return;
    const rel = node?.path ?? '';
    const action = await api.treeMenu(rel, node ? node.kind : 'root');
    if (!action) return;
    const dir = !node ? '' : node.kind === 'dir' ? node.path : dirOf(node.path);
    const refresh = async () => { const next = await api.reload(); if (next) showWorkspace(next); };
    if (action === 'newFile' || action === 'newFolder') {
      const kind = action === 'newFile' ? 'file' : 'folder';
      setPrompt({
        title: translate(lang, kind === 'file' ? 'newFileName' : 'newFolderName'),
        initial: kind === 'file' ? '.md' : '',
        selectTo: 0,
        submit: async (name) => {
          try {
            const created = await api.createEntry(dir, name, kind);
            await refresh();
            if (dir) setExpanded((s) => new Set(s).add(dir));
            if (kind === 'file') openInEditor(created);
            return null;
          } catch (e) { return errorText(e); }
        },
      });
    } else if (action === 'rename' && node) {
      const dot = node.kind === 'dir' ? -1 : node.name.lastIndexOf('.');
      setPrompt({
        title: translate(lang, 'renameTo', node.name),
        initial: node.name,
        selectTo: dot > 0 ? dot : node.name.length,
        submit: async (name) => {
          try {
            const to = await api.renameEntry(node.path, name);
            editor.current?.renamed(node.path, to);
            await refresh();
            return null;
          } catch (e) { return errorText(e); }
        },
      });
    } else if (action === 'delete' && node) {
      try {
        await api.trashEntry(node.path);
        editor.current?.removed(node.path);
        await refresh();
      } catch (e) {
        toast({ kind: 'error', title: errorText(e) });
      }
    }
  }, [lang, showWorkspace, openInEditor, toast]);

  const changeSettings = useCallback((patch: Partial<AppSettings>) => {
    void api.setSettings(patch).then(setSettings);
  }, []);

  const generatePdf = useCallback(async () => {
    if (!wsRef.current || exportStage) return;
    // the PDF is made from the files on disk: unsaved changes are saved first (or left out, if the user says so)
    if (!(await guard())) return;
    setExportStage('start');
    let r: ExportOutcome;
    try {
      r = await api.exportPdf();
    } catch (e) {
      r = { status: 'error', message: String((e as Error).message ?? e) };
    }
    setExportStage(null);
    if (r.status === 'saved') {
      setExportWarnings(r.warnings);
      const path = r.path;
      toast({
        kind: 'success',
        title: translate(lang, 'exportDone', r.pages, r.seconds.toFixed(1)),
        text: path,
        actions: [
          { label: translate(lang, 'openPdf'), run: () => void api.openFile(path) },
          { label: translate(lang, 'showInFolder'), run: () => void api.revealFile(path) },
        ],
      });
    } else if (r.status === 'error') {
      toast({ kind: 'error', title: translate(lang, 'exportFailed'), text: r.message });
    }
  }, [exportStage, lang, toast, guard]);

  // Configuration sources that disagree: offered once per set of sources, the warning stays in the list
  const alignOffered = useRef(new Set<string>());
  useEffect(() => {
    if (!ws?.configMisaligned) return;
    const key = `${ws.root}|${ws.configSources.join('|')}`;
    if (alignOffered.current.has(key)) return;
    alignOffered.current.add(key);
    toast({
      kind: 'info', sticky: true,
      title: translate(lang, 'configMisaligned', ws.configSources.join(', ')),
      text: translate(lang, 'configMisalignedText'),
      actions: [{
        label: translate(lang, 'alignConfig'),
        run: () => void (async () => {
          if (!(await guard())) return;
          try {
            const next = await api.alignConfig();
            if (next) showWorkspace(next);
            toast({ kind: 'success', title: translate(lang, 'configAligned') });
          } catch (e) {
            toast({ kind: 'error', title: errorText(e) });
          }
        })(),
      }],
    });
  }, [ws, lang, toast, guard, showWorkspace]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'o') { e.preventDefault(); void (e.shiftKey ? openFolder() : openFile()); }
      else if (k === 'e' && e.shiftKey) { e.preventDefault(); void generatePdf(); }
      else if (k === ',') { e.preventDefault(); setShowSettings(true); }
      else if (k === 'r' && !e.shiftKey) { e.preventDefault(); void reload(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openFile, openFolder, generatePdf, reload]);

  // Files and folders dropped on the window
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
    const enter = (e: DragEvent) => { if (hasFiles(e)) { depth++; setDragging(true); } };
    const leave = (e: DragEvent) => { if (hasFiles(e) && --depth <= 0) { depth = 0; setDragging(false); } };
    const over = (e: DragEvent) => { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; };
    const drop = (e: DragEvent) => {
      e.preventDefault();
      depth = 0;
      setDragging(false);
      const file = e.dataTransfer?.files[0];
      const path = file && api.pathForFile(file);
      if (path) void openPath(path);
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragleave', leave);
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, [openPath]);

  // Sidebar width, dragged with the splitter
  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const target = e.currentTarget as HTMLElement;
    target.classList.add('dragging');
    const move = (ev: MouseEvent) => setSidebarWidth(Math.min(600, Math.max(180, ev.clientX)));
    const up = () => {
      target.classList.remove('dragging');
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  const toggle = useCallback((path: string) => setExpanded((s) => {
    const n = new Set(s);
    if (n.has(path)) n.delete(path); else n.add(path);
    return n;
  }), []);

  const warnings = exportWarnings ?? ws?.warnings ?? [];
  const errors = warnings.filter((w) => w.severity === 'error').length;

  const configLabel = useMemo(() => {
    if (!ws) return '';
    const name = (p?: string) => (p ?? '').split(/[\\/]/).pop() ?? '';
    if (ws.configSources.length > 1) return t('configMany', ws.configSources.join(', '));
    switch (ws.config.kind) {
      case 'yaml': return t('configYaml');
      case 'comment': return t('configComment', name(ws.config.path));
      case 'external': return t('configExternal', name(ws.config.path));
      default: return t('configNone');
    }
  }, [ws, t]);

  if (!settings || !system) return null;

  const stageIndex = exportStage === 'start' ? -1 : exportStage ? STAGES.indexOf(exportStage) : -2;

  return (
    <LanguageContext.Provider value={lang}>
      <div className="app">
        <div className="toolbar">
          <button className="btn" onClick={openFile} title="Ctrl+O"><IconMarkdown />{t('openFile')}</button>
          <button className="btn" onClick={openFolder} title="Ctrl+Shift+O"><IconFolder />{t('openFolder')}</button>
          {ws && <>
            <span className="sep" />
            <button className="btn" onClick={() => void editor.current?.saveAll()} disabled={!dirty} title={`${t('saveAll')} (Ctrl+S: ${t('save').toLowerCase()})`}>
              <IconSave />{t('saveAll')}
            </button>
            <button className="btn icon" onClick={reload} title={`${t('reload')} (Ctrl+R)`}><IconReload /></button>
            <button className="btn icon" onClick={close} title={t('closeWorkspace')}><IconClose /></button>
          </>}
          <span className="spacer" />
          <button className="btn primary" onClick={generatePdf} disabled={!ws || !!exportStage || !ws.files.length}
            title="Ctrl+Shift+E"><IconPdf />{t('generatePdf')}</button>
          <button className="btn icon" onClick={() => setShowSettings(true)} title={`${t('settings')} (Ctrl+,)`}><IconGear /></button>
        </div>

        <div className="body" style={{ ['--sidebar-width' as string]: `${ws ? sidebarWidth : 0}px` }}>
          {ws ? (
            <aside className="sidebar">
              <div className="ws-head">
                <div className="ws-kind">{t(ws.singleFile ? 'singleFile' : 'project')}</div>
                <div className="ws-title" title={ws.root}>{ws.title}</div>
                <div className="ws-meta">
                  {[ws.version, ws.files.length === 1 ? t('fileInPdf') : t('filesInPdf', ws.files.length)].filter(Boolean).join(' · ')}
                </div>
                <div className="ws-meta">{configLabel}</div>
                {ws.singleFile && (
                  <button className="btn small" onClick={() => openPath(ws.target, true)} title={t('openAsProjectHint')}>
                    <IconFolder />{t('openAsProject')}
                  </button>
                )}
              </div>
              <Tree nodes={ws.tree} selected={cursor ?? activePath} expanded={expanded}
                onSelect={(n) => setCursor(n.path)} onActivate={(n) => { if (n.kind !== 'dir') openInEditor(n.path); }}
                onToggle={toggle} onContextMenu={ws.singleFile ? undefined : treeMenu} />
              {ws.treeTruncated && <div className="tree-note">{t('treeTruncated')}</div>}
            </aside>
          ) : <div />}
          {ws ? <div className="splitter" onMouseDown={startResize} /> : <div />}

          <main className="main">
            {!ws && (
              <div className="welcome-scroll"><div className="welcome">
                <h1>{t('welcomeTitle')}</h1>
                <p>{t('welcomeText')}</p>
                <div className="actions">
                  <button className="btn" onClick={openFile}><IconMarkdown />{t('openFile')}</button>
                  <button className="btn" onClick={openFolder}><IconFolder />{t('openFolder')}</button>
                </div>
                {settings.recent.length > 0 && <>
                  <h2>{t('recent')}</h2>
                  <ul className="recent">
                    {settings.recent.map((r) => (
                      <li key={r.path} onClick={() => openPath(r.path)} title={r.path}>
                        {r.kind === 'folder' ? <IconFolder /> : <IconMarkdown />}
                        <div className="r-text">
                          <div className="r-title">{r.title}</div>
                          <div className="r-path">{r.path}</div>
                        </div>
                        <button className="btn icon small r-remove" title={t('removeRecent')}
                          onClick={(e) => { e.stopPropagation(); void api.removeRecent(r.path).then(setSettings); }}>
                          <IconClose />
                        </button>
                      </li>
                    ))}
                  </ul>
                </>}
              </div></div>
            )}
            {ws && (
              <EditorArea key={`${ws.root}|${ws.singleFile}`} ref={editor} ws={ws} settings={settings} lang={lang}
                dark={theme === 'dark'} toast={toast}
                onActiveChange={(p) => { setActivePath(p); setCursor(null); }}
                onDirtyChange={(d) => { setDirty(d); api.setDirty(d); }}
                onZoomChange={(z) => changeSettings({ previewZoom: z })} />
            )}
          </main>
        </div>

        {ws && (
          <div className="warnings">
            <div className={`warnings-head${errors ? ' has-errors' : warnings.length ? ' has-warnings' : ''}`}
              onClick={() => setWarningsOpen((o) => !o)}>
              {warnings.length ? <IconAlert /> : <IconCheck />}
              <span>{warnings.length ? t('warnings') : t('noWarnings')}</span>
              {warnings.length > 0 && <span className="count">({warnings.length})</span>}
            </div>
            {warningsOpen && warnings.length > 0 && (
              <div className="warnings-list">
                {warnings.map((w, i) => (
                  <div key={i} className={`warning ${w.severity}`}>
                    <span className="sev">●</span>
                    {w.file && <span className="where">{w.file}{w.line ? `:${w.line}` : ''}{w.rule ? ` ${w.rule}` : ''}</span>}
                    <span>{w.message}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {exportStage && exportStage !== 'start' && (
          <div className="backdrop">
            <div className="dialog" role="dialog" aria-label={t('generatePdf')}>
              <div className="dialog-head">{ws?.title}</div>
              <div className="dialog-body">
                <ul className="stages">
                  {STAGES.map((s, i) => (
                    <li key={s} className={i < stageIndex ? 'done' : i === stageIndex ? 'active' : ''}>
                      {i < stageIndex ? <IconCheck /> : i === stageIndex ? <span className="spinner" /> : <span className="dot" />}
                      {t(`stage_${s}`)}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {showSettings && (
          <SettingsDialog settings={settings} version={system.version} onChange={changeSettings} onClose={() => setShowSettings(false)} />
        )}

        <div className="toasts">
          {toasts.map((x) => (
            <div key={x.id} className={`toast ${x.kind}`}>
              <div className="t-title">{x.title}</div>
              {x.text && <div className="t-text">{x.text}</div>}
              <div className="t-actions">
                {x.actions?.map((a) => (
                  <button key={a.label} className="btn small" onClick={() => { a.run(); dismiss(x.id); }}>{a.label}</button>
                ))}
                <button className="btn small" onClick={() => dismiss(x.id)}>{t('dismiss')}</button>
              </div>
            </div>
          ))}
        </div>

        {prompt && <PromptDialog req={prompt} onClose={() => setPrompt(null)} />}

        {dragging && <div className="drop-hint" />}
      </div>
    </LanguageContext.Provider>
  );
}

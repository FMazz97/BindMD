import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppSettings, ExportOutcome, ExportStage, Language, SystemInfo, TreeNode, WarningInfo, WorkspaceInfo,
} from '../../shared/types';
import { t as translate } from '../../shared/i18n';
import {
  IconAlert, IconCheck, IconClose, IconFolder, IconGear, IconMarkdown, IconPdf, IconReload,
} from './icons';
import { LanguageContext } from './i18n';
import { SettingsDialog } from './SettingsDialog';
import { allDirs, countNodes, Tree } from './Tree';

const api = window.bindmd;
const STAGES: ExportStage[] = ['pandoc', 'layout', 'pages', 'final', 'overlay'];
/** Trees up to this size open fully expanded */
const EXPAND_ALL_LIMIT = 300;

interface Toast {
  id: number;
  kind: 'success' | 'error';
  title: string;
  text?: string;
  actions?: { label: string; run: () => void }[];
}

/** URL of a workspace file, served by the main process (bmd:// protocol, limited to the workspace). */
const workspaceUrl = (rel: string, stamp: number) =>
  `bmd://workspace/${rel.split('/').map(encodeURIComponent).join('/')}?v=${stamp}`;

function findNode(nodes: TreeNode[], path: string): TreeNode | null {
  for (const n of nodes) {
    if (n.path === path) return n;
    const c = n.children && findNode(n.children, path);
    if (c) return c;
  }
  return null;
}

export function App() {
  const [system, setSystem] = useState<SystemInfo | null>(null);
  const [systemDark, setSystemDark] = useState(false);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [ws, setWs] = useState<WorkspaceInfo | null>(null);
  const [wsStamp, setWsStamp] = useState(0);
  const [selected, setSelected] = useState<TreeNode | null>(null);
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
  useEffect(() => { document.title = ws ? `${ws.title} — BindMD` : 'BindMD'; }, [ws]);

  const toast = useCallback((x: Omit<Toast, 'id'>) => {
    const id = Date.now() + Math.random();
    setToasts((all) => [...all, { ...x, id }]);
    if (x.kind === 'success') setTimeout(() => setToasts((all) => all.filter((y) => y.id !== id)), 10000);
  }, []);
  const dismiss = (id: number) => setToasts((all) => all.filter((y) => y.id !== id));

  /** Shows a workspace, keeping the expanded folders and the selection when it is the same one. */
  const showWorkspace = useCallback((next: WorkspaceInfo) => {
    const prev = wsRef.current;
    const same = prev?.root === next.root && prev.singleFile === next.singleFile;
    wsRef.current = next;
    setWs(next);
    setWsStamp(Date.now());
    if (!same) {
      setExportWarnings(null);
      setExpanded(new Set(countNodes(next.tree) <= EXPAND_ALL_LIMIT ? allDirs(next.tree) : []));
    }
    setSelected((sel) => {
      const kept = same && sel ? findNode(next.tree, sel.path) : null;
      return kept ?? (next.files[0] ? findNode(next.tree, next.files[0]) : null);
    });
    void api.getSettings().then(setSettings); // the recent list changed in the main process
  }, []);

  const openError = useCallback((path: string, message: string) => {
    toast({ kind: 'error', title: translate(lang, 'openError', path, message) });
  }, [lang, toast]);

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
  useEffect(() => api.onOpenError(openError), [openError]);

  const run = useCallback(async (p: Promise<WorkspaceInfo | null>, path?: string) => {
    try {
      const next = await p;
      if (next) showWorkspace(next);
    } catch (e) {
      openError(path ?? '', String((e as Error).message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
    }
  }, [showWorkspace, openError]);

  const openFile = useCallback(() => run(api.openDialog('file')), [run]);
  const openFolder = useCallback(() => run(api.openDialog('folder')), [run]);
  const openPath = useCallback((path: string, asProject?: boolean) => run(api.openPath(path, asProject), path), [run]);
  const reload = useCallback(() => run(api.reload()), [run]);
  const close = useCallback(() => {
    void api.close();
    wsRef.current = null;
    setWs(null);
    setSelected(null);
    setExportWarnings(null);
  }, []);

  const changeSettings = useCallback((patch: Partial<AppSettings>) => {
    void api.setSettings(patch).then(setSettings);
  }, []);

  const generatePdf = useCallback(async () => {
    if (!wsRef.current || exportStage) return;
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
  }, [exportStage, lang, toast]);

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
              <Tree nodes={ws.tree} selected={selected?.path ?? null} expanded={expanded}
                onSelect={setSelected} onToggle={toggle} />
              {ws.treeTruncated && <div className="tree-note">{t('treeTruncated')}</div>}
            </aside>
          ) : <div />}
          {ws ? <div className="splitter" onMouseDown={startResize} /> : <div />}

          <main className="main">
            {!ws && (
              <div className="welcome">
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
              </div>
            )}
            {ws && selected?.kind === 'image' && (
              <div className="file-view">
                <h2>{selected.name}</h2>
                <div className="path">{t('imageFile')} · {selected.path}</div>
                <img src={workspaceUrl(selected.path, wsStamp)} alt={selected.name} />
              </div>
            )}
            {ws && selected?.kind === 'md' && (
              <div className="file-view">
                <h2>{selected.name}</h2>
                <div className="path">{selected.path} · {t(selected.included ? 'includedInPdf' : 'notIncludedInPdf')}</div>
                <p className="note">{t('editorComing')}</p>
              </div>
            )}
            {ws && (!selected || selected.kind === 'dir') && <div className="empty">{t('selectFile')}</div>}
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

        {dragging && <div className="drop-hint" />}
      </div>
    </LanguageContext.Provider>
  );
}

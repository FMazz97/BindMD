import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppSettings, ExportOutcome, ExportStage, Language, PrintSettings, SystemInfo, TreeAction, TreeNode, WarningInfo, WorkspaceInfo,
} from '../../shared/types';
import { EditorArea, type EditorAreaHandle, type Toast as ToastInput } from './EditorArea';
import { PromptDialog, type PromptRequest } from './PromptDialog';
import { ConfirmDialog, type ConfirmRequest } from './ConfirmDialog';
import { t as translate } from '../../shared/i18n';
import { warningText } from '../../shared/warnings';
import {
  IconAlert, IconCheck, IconClose, IconFolder, IconGear, IconMarkdown, IconNewFile, IconNewFolder, IconPrint, IconRedo, IconReload, IconSave, IconUndo,
} from './icons';
import { LanguageContext } from './i18n';
import { SettingsDialog } from './SettingsDialog';
import { FixAllDialog } from './FixAllDialog';
import { PrintPanel, type PrintPage } from './PrintPanel';
import { PrintPreview } from './PrintPreview';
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
  const [question, setQuestion] = useState<(ConfirmRequest & { resolve: (v: string) => void }) | null>(null);
  /** Asks a question in a dialog of the app (it follows the theme, the Windows message box does not) */
  const ask = useCallback((req: ConfirmRequest) => new Promise<string>((resolve) => setQuestion({ ...req, resolve })), []);
  const [dirty, setDirty] = useState(false);
  const [history, setHistory] = useState({ undo: false, redo: false });
  // zoom of the preview: automatic at every start, changed by hand only for this session
  const [previewZoom, setPreviewZoom] = useState(0);
  const editor = useRef<EditorAreaHandle>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [exportStage, setExportStage] = useState<ExportStage | 'start' | null>(null);
  const [exportWarnings, setExportWarnings] = useState<WarningInfo[] | null>(null);
  /** Warnings of the files open in the editor, from their current text (they replace those read from the disk) */
  const [liveWarnings, setLiveWarnings] = useState<Map<string, WarningInfo[]>>(new Map());
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [showSettings, setShowSettings] = useState(false);
  const [showPrint, setShowPrint] = useState(false);
  const [showFixAll, setShowFixAll] = useState(false);
  const [fixing, setFixing] = useState(false);
  const [printPage, setPrintPage] = useState<PrintPage>('document');
  // print preview: the PDF made from the settings of the print panel
  const [preview, setPreview] = useState<{ pdf: Uint8Array; pages: number; name: string } | null>(null);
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
    setToasts((all) => [...all.filter((y) => !x.key || y.key !== x.key), { ...x, id }]);
    if (!x.sticky && x.kind !== 'error') setTimeout(() => setToasts((all) => all.filter((y) => y.id !== id)), 10000);
  }, []);
  const dismiss = (id: number) => setToasts((all) => all.filter((y) => y.id !== id));

  /** File to open in the editor once it is there (it mounts with the workspace) */
  const pendingOpen = useRef<string | null>(null);

  /** Shows a workspace, keeping the expanded folders and the selection when it is the same one. */
  const showWorkspace = useCallback((next: WorkspaceInfo) => {
    const prev = wsRef.current;
    const same = prev?.root === next.root && prev.singleFile === next.singleFile;
    // a Markdown file that was opened (start screen, recent list, command line) goes to the editor, even when it
    // opened its folder as a project
    const sep = next.root.includes('\\') ? '\\' : '/';
    const opened = next.target !== prev?.target && /\.(md|txt)$/i.test(next.target) && next.target.startsWith(next.root + sep)
      ? next.target.slice(next.root.length + 1).split(sep).join('/') : null;
    wsRef.current = next;
    setWs(next);
    setLiveWarnings(new Map());   // the editor checks the open file again
    if (!same) {
      setExportWarnings(null);
      setExpanded(new Set(countNodes(next.tree) <= EXPAND_ALL_LIMIT ? allDirs(next.tree) : []));
      setActivePath(null);
      // otherwise the first file of the PDF opens by itself (README.md, or the single file)
      pendingOpen.current = opened ?? next.files[0] ?? null;
    } else if (opened) {
      pendingOpen.current = opened;
    }
    void api.getSettings().then(setSettings); // the recent list changed in the main process
  }, []);

  useEffect(() => {
    const rel = pendingOpen.current;
    if (!ws || !rel || !editor.current) return;
    pendingOpen.current = null;
    void editor.current.open(rel).catch(() => {});
  }, [ws]);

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

  const openInEditor = useCallback((rel: string, focus = true) => {
    editor.current?.open(rel, '', focus).catch((e) => toast({ kind: 'error', title: errorText(e) }));
  }, [toast]);

  /** New file, new folder (in the folder of `node`, or in the root), rename, delete. */
  const treeAction = useCallback(async (node: TreeNode | null, action: TreeAction) => {
    const current = wsRef.current;
    if (!current || current.singleFile) return;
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
      const answer = await ask({
        title: translate(lang, 'deleteTitle'),
        message: translate(lang, 'deleteQuestion', node.name),
        detail: node.kind === 'dir' ? translate(lang, 'deleteFolderDetail') : undefined,
        buttons: [
          { label: translate(lang, 'deleteButton'), value: 'delete', danger: true },
          { label: translate(lang, 'cancel'), value: 'cancel' },
        ],
        cancel: 'cancel',
      });
      if (answer !== 'delete') return;
      try {
        await api.trashEntry(node.path);
        editor.current?.removed(node.path);
        await refresh();
      } catch (e) {
        toast({ kind: 'error', title: errorText(e) });
      }
    }
  }, [lang, showWorkspace, openInEditor, toast, ask]);

  const treeMenu = useCallback(async (node: TreeNode | null) => {
    if (!wsRef.current || wsRef.current.singleFile) return;
    const action = await api.treeMenu(node?.path ?? '', node ? node.kind : 'root');
    if (action) void treeAction(node, action);
  }, [treeAction]);

  const changeSettings = useCallback((patch: Partial<AppSettings>) => {
    void api.setSettings(patch).then(setSettings);
  }, []);

  const generatePdf = useCallback(async (values?: PrintSettings) => {
    if (!wsRef.current || exportStage) return;
    // the PDF is made from the files on disk: unsaved changes are saved first (or left out, if the user says so)
    if (!(await guard())) return;
    setExportStage('start');
    let r: ExportOutcome;
    try {
      r = await api.exportPdf(values);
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

  /** A PDF was saved (Generate PDF…, Save PDF… of the print preview): message with Open and Show in folder */
  const pdfSaved = useCallback((path: string, title: string) => {
    toast({
      kind: 'success', title, text: path,
      actions: [
        { label: translate(lang, 'openPdf'), run: () => void api.openFile(path) },
        { label: translate(lang, 'showInFolder'), run: () => void api.revealFile(path) },
      ],
    });
  }, [lang, toast]);

  // ---------- print panel ----------

  /** "Save settings": into the configuration; a project without one asks where to create it */
  const saveSettings = useCallback(async (values: PrintSettings): Promise<boolean> => {
    const w = wsRef.current;
    if (!w) return false;
    // a block in a Markdown file is written on disk: unsaved changes of the open files first
    if ((w.config.kind === 'comment' || w.config.kind === 'none') && !(await guard())) return false;
    try {
      let r = await api.saveSettings(values);
      if (r.status === 'needsTarget') {
        const file = w.print.blockFile;
        const answer = await ask({
          title: translate(lang, 'ppWhereTitle'),
          message: translate(lang, 'ppWhereMessage'),
          detail: translate(lang, 'ppWhereDetail', file ?? 'README.md'),
          buttons: [
            { label: translate(lang, 'ppWhereYaml'), value: 'yaml', primary: true, title: translate(lang, 'ppWhereYamlTip') },
            ...(file ? [{ label: translate(lang, 'ppWhereBlock', file), value: 'block', title: translate(lang, 'ppWhereBlockTip', file) }] : []),
            { label: translate(lang, 'cancel'), value: 'cancel' },
          ],
          cancel: 'cancel',
        });
        if (answer === 'cancel') return false;
        r = await api.saveSettings(values, answer === 'yaml' ? { kind: 'yaml' } : { kind: 'block', file: file! });
      }
      if (r.status === 'saved') {
        showWorkspace(r.ws);
        toast({ kind: 'success', title: translate(lang, 'ppSaved', r.files.join(', ') || '—') });
        return true;
      }
      if (r.status === 'error') toast({ kind: 'error', title: translate(lang, 'ppSaveFailed'), text: r.message });
    } catch (e) {
      toast({ kind: 'error', title: translate(lang, 'ppSaveFailed'), text: errorText(e) });
    }
    return false;
  }, [lang, toast, ask, guard, showWorkspace]);

  /** "Fix all" of the warnings panel: the kinds chosen, in every file (open files with unsaved changes in the editor) */
  const fixAll = useCallback(async (files: string[], kinds: string[]) => {
    setFixing(true);
    try {
      const r = await api.fixAll(files, kinds, editor.current?.dirtyTexts() ?? {});
      if (r.status === 'done') {
        for (const [rel, text] of Object.entries(r.texts)) editor.current?.setText(rel, text);
        showWorkspace(r.ws);
        setShowFixAll(false);
        toast(r.fixed ? { kind: 'success', title: translate(lang, 'fixAllDone', r.fixed, r.files) } : { kind: 'info', title: translate(lang, 'fixAllNothing') });
      } else toast({ kind: 'error', title: translate(lang, 'fixAllFailed'), text: r.message });
    } catch (e) {
      toast({ kind: 'error', title: translate(lang, 'fixAllFailed'), text: errorText(e) });
    } finally {
      setFixing(false);
    }
  }, [lang, toast, showWorkspace]);

  /** "Move to …" of the print panel: the configuration between bindmd.yaml and the block of the main file */
  const moveSettings = useCallback(async (to: 'yaml' | 'block') => {
    // the block is written in (or removed from) a Markdown file: unsaved changes of the open files first
    if (!(await guard())) return;
    try {
      const r = await api.moveConfig(to);
      if (r.status === 'saved') {
        showWorkspace(r.ws);
        toast({ kind: 'success', title: translate(lang, 'ppMoved', r.files.join(', ')) });
      } else if (r.status === 'error') toast({ kind: 'error', title: translate(lang, 'ppMoveFailed'), text: r.message });
    } catch (e) {
      toast({ kind: 'error', title: translate(lang, 'ppMoveFailed'), text: errorText(e) });
    }
  }, [lang, toast, guard, showWorkspace]);

  /** "Print preview": the whole PDF with the settings shown in the panel */
  const printPreview = useCallback(async (values: PrintSettings) => {
    if (!wsRef.current || exportStage) return;
    if (!(await guard())) return;
    setExportStage('start');
    try {
      const r = await api.printPreview(values);
      if (r.status === 'ready') {
        setExportWarnings(r.warnings);
        setPreview({ pdf: r.pdf, pages: r.pages, name: r.name });
      } else {
        toast({ kind: 'error', title: translate(lang, 'previewFailed'), text: r.message });
      }
    } catch (e) {
      toast({ kind: 'error', title: translate(lang, 'previewFailed'), text: errorText(e) });
    } finally {
      setExportStage(null);
    }
  }, [exportStage, guard, lang, toast]);

  const savePreview = useCallback(async () => {
    const r = await api.savePreview();
    if (r.status === 'saved') pdfSaved(r.path, translate(lang, 'previewSaved', r.pages));
    else if (r.status === 'error') toast({ kind: 'error', title: translate(lang, 'exportFailed'), text: r.message });
  }, [lang, toast, pdfSaved]);

  const closePreview = useCallback(() => { setPreview(null); void api.closePreview(); }, []);

  /** Closes the print panel; with unsaved changes it asks first */
  const closePrint = useCallback(async (dirtyPanel: boolean) => {
    if (dirtyPanel) {
      const answer = await ask({
        title: translate(lang, 'ppTitle'),
        message: translate(lang, 'ppDiscard'),
        buttons: [
          { label: translate(lang, 'ppDiscardBtn'), value: 'close', danger: true },
          { label: translate(lang, 'ppKeepEditing'), value: 'keep' },
        ],
        cancel: 'keep',
      });
      if (answer !== 'close') return;
    }
    setShowPrint(false);
  }, [ask, lang]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'o') { e.preventDefault(); void (e.shiftKey ? openFolder() : openFile()); }
      else if (k === 'p' && !e.shiftKey && wsRef.current) { e.preventDefault(); setPrintPage('document'); setShowPrint(true); }
      else if (k === ',') { e.preventDefault(); setShowSettings(true); }
      else if (k === 'r' && !e.shiftKey) { e.preventDefault(); void reload(); }
      else if (k === 'q' && !e.shiftKey && wsRef.current) { e.preventDefault(); void close(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openFile, openFolder, reload, close]);

  // Files and folders dropped on the window
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
    const enter = (e: DragEvent) => { if (hasFiles(e)) { depth++; setDragging(true); } };
    const leave = (e: DragEvent) => { if (hasFiles(e) && --depth <= 0) { depth = 0; setDragging(false); } };
    // only files from outside: drags inside the interface (files of the print panel) keep their own drop effect
    const over = (e: DragEvent) => { if (!hasFiles(e)) return; e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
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

  // file checks (markdownlint, links) come from the workspace or from the editor; the others from the last PDF, if any
  const warnings = useMemo(() => {
    const isCheck = (w: WarningInfo) => w.source === 'lint' || w.source === 'links';
    const general = (exportWarnings ?? ws?.warnings ?? []).filter((w) => !isCheck(w));
    const checks = (ws?.warnings ?? []).filter((w) => isCheck(w) && !(w.file && liveWarnings.has(w.file)));
    // print order: general warnings first, then the files as in the PDF (the others after, by name), then the lines
    const order = new Map((ws?.files ?? []).map((f, i) => [f, i]));
    const rank = (w: WarningInfo) => (!w.file ? -1 : order.get(w.file) ?? order.size);
    return [...general, ...checks, ...[...liveWarnings.values()].flat()]
      .map((w, i) => ({ w, i }))
      .sort((a, b) => rank(a.w) - rank(b.w) || (a.w.file && b.w.file && rank(a.w) === order.size ? a.w.file.localeCompare(b.w.file) : 0)
        || (a.w.line ?? 0) - (b.w.line ?? 0) || (a.w.column ?? 0) - (b.w.column ?? 0) || a.i - b.i)
      .map((x) => x.w);
  }, [exportWarnings, ws, liveWarnings]);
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
            <button className="btn icon" onClick={() => editor.current?.undo()} disabled={!history.undo} title={`${t('undo')} (Ctrl+Z)`}><IconUndo /></button>
            <button className="btn icon" onClick={() => editor.current?.redo()} disabled={!history.redo} title={`${t('redo')} (Ctrl+Y)`}><IconRedo /></button>
            <span className="sep" />
            <button className="btn icon" onClick={reload} title={`${t('reload')} (Ctrl+R)`}><IconReload /></button>
            <button className="btn icon" onClick={close} title={`${t('closeWorkspace')} (Ctrl+Q)`}><IconClose /></button>
          </>}
          <span className="spacer" />
          <button className="btn primary" onClick={() => { setPrintPage('document'); setShowPrint(true); }} disabled={!ws} title={t('printTip')}><IconPrint />{t('print')}</button>
          <button className="btn icon" onClick={() => setShowSettings(true)} title={`${t('settings')} (Ctrl+,)`}><IconGear /></button>
        </div>

        <div className="body" style={{ ['--sidebar-width' as string]: `${ws ? sidebarWidth : 0}px` }}>
          {ws ? (
            <aside className="sidebar">
              <div className="ws-head" title={ws.singleFile ? undefined : t('wsHeadTip')}
                onDoubleClick={(e) => {
                  if ((e.target as HTMLElement).closest('button')) return;
                  setPrintPage('document'); setShowPrint(true);
                }}>
                <div className="ws-kind">
                  <span>{t(ws.singleFile ? 'singleFile' : 'project')}</span>
                  {!ws.singleFile && (
                    <span className="ws-actions">
                      <button className="row-btn" title={t('treeNewFileRoot')} onClick={() => void treeAction(null, 'newFile')}><IconNewFile /></button>
                      <button className="row-btn" title={t('treeNewFolderRoot')} onClick={() => void treeAction(null, 'newFolder')}><IconNewFolder /></button>
                    </span>
                  )}
                </div>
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
                onSelect={(n) => setCursor(n.path)} onActivate={(n, focus) => { if (n.kind !== 'dir') openInEditor(n.path, focus); }}
                onToggle={toggle} onContextMenu={ws.singleFile ? undefined : treeMenu}
                onAction={ws.singleFile ? undefined : (n, a) => void treeAction(n, a)} openMuted={settings.treeOpenOtherFolders}
                showOther={settings.treeShowOtherFiles} />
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
                onHistoryChange={(h) => setHistory((o) => (o.undo === h.undo && o.redo === h.redo ? o : h))}
                previewZoom={previewZoom} onZoomChange={setPreviewZoom}
                onFontSize={(px) => changeSettings({ editorFontSize: px })}
                ask={ask}
                onLiveWarnings={(rel, found) => setLiveWarnings((m) => new Map(m).set(rel, found))} />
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
              {warnings.some((w) => w.fix && w.file) && (
                <button className="btn small fix-all-btn" title={t('fixAllTip')}
                  onClick={(e) => { e.stopPropagation(); setShowFixAll(true); }}>{t('fixAll')}</button>
              )}
              <span className="spacer" />
              <button className="btn small" title={t('warningsSettingsTip')}
                onClick={(e) => { e.stopPropagation(); setPrintPage('warnings'); setShowPrint(true); }}><IconGear />{t('warningsSettings')}</button>
            </div>
            {warningsOpen && warnings.length > 0 && (
              <div className="warnings-list">
                {warnings.map((w, i) => (
                  <div key={i} className={`warning ${w.severity}`}>
                    <span className="line-no">{w.line ?? ''}</span>
                    <span className="sev">●</span>
                    {w.file && /\.(md|txt)$/i.test(w.file)
                      ? <button className="where link" title={t('lintGoTo')}
                        onClick={() => void editor.current?.reveal(w.file!, w.line, w.column)}>
                        {w.file}{w.rule ? ` ${w.rule}` : ''}
                      </button>
                      : <span className="where">{w.file ?? ''}</span>}
                    <span className="text">{warningText(lang, w)}</span>
                    {/* one column per button: "Turn off" stays in its column when there is no "Fix" */}
                    <span className="action">
                      {w.fix && (
                        <button className="btn small" title={t('lintFixTip')} onClick={() => void editor.current?.fixWarning(w)}>{t('lintFix')}</button>
                      )}
                    </span>
                    <span className="action">
                      {w.source === 'lint' && w.rule && w.line && (
                        <button className="btn small" title={t('lintDisableTip', ws.lintMarkers.start, ws.lintMarkers.stop)}
                          onClick={() => void editor.current?.disableWarning(w)}>{t('lintDisable')}</button>
                      )}
                    </span>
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

        {showFixAll && ws && (
          <FixAllDialog warnings={warnings} lang={lang} busy={fixing} onFix={(f, k) => void fixAll(f, k)} onClose={() => setShowFixAll(false)} />
        )}
        {showPrint && ws && (
          <PrintPanel ws={ws} busy={!!exportStage} initialPage={printPage} saveAll={settings?.printSaveAll ?? true}
            onSaveAll={(all) => void changeSettings({ printSaveAll: all })} onMove={(to) => void moveSettings(to)} onSave={saveSettings} onPreview={(v) => void printPreview(v)}
            onGenerate={(v) => void generatePdf(v)} onClose={(d) => void closePrint(d)} />
        )}
        {preview && <PrintPreview pdf={preview.pdf} pages={preview.pages} name={preview.name} onSave={() => void savePreview()} onClose={closePreview} />}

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
                  <button key={a.label} className="btn small" title={a.title} onClick={() => { a.run(); dismiss(x.id); }}>{a.label}</button>
                ))}
                <button className="btn small" title={x.dismissTitle} onClick={() => dismiss(x.id)}>{t('dismiss')}</button>
              </div>
            </div>
          ))}
        </div>

        {prompt && <PromptDialog req={prompt} onClose={() => setPrompt(null)} />}
        {question && <ConfirmDialog req={question} onAnswer={(v) => { question.resolve(v); setQuestion(null); }} />}

        {dragging && <div className="drop-hint" />}
      </div>
    </LanguageContext.Provider>
  );
}

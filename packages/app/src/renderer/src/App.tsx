import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type {
  AppSettings, ExportOutcome, ExportStage, Language, PrintSettings, SystemInfo, TreeAction, TreeNode, WarningInfo, WorkspaceInfo,
} from '../../shared/types';
import { EditorArea, splitKey, type EditorAreaHandle, type Toast as ToastInput } from './EditorArea';
import { PromptDialog, type PromptRequest } from './PromptDialog';
import { ConfirmDialog, type ConfirmRequest } from './ConfirmDialog';
import { UnsavedDialog, type UnsavedAnswer, type UnsavedFile } from './UnsavedDialog';
import { t as translate } from '../../shared/i18n';
import { warningText } from '../../shared/warnings';
import {
  IconAlert, IconCheck, IconClose, IconFolder, IconGear, IconMarkdown, IconNewFile, IconNewFolder, IconPrint, IconRedo, IconSave, IconUndo,
} from './icons';
import { LanguageContext } from './i18n';
import { SettingsDialog } from './SettingsDialog';
import { FixAllDialog } from './FixAllDialog';
import { HistoryButton } from './HistoryButton';
import { RecentButton } from './RecentButton';
import { SaveButton, type SaveGroup } from './SaveButton';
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
/** File key of a path of a workspace */
const keyOf = (id: number, rel: string) => `${id}/${rel}`;
/** Absolute path of a file of a workspace */
const absOf = (w: WorkspaceInfo, rel: string) => {
  const sep = w.root.includes('\\') ? '\\' : '/';
  return w.root + sep + rel.split('/').join(sep);
};

export function App() {
  const [system, setSystem] = useState<SystemInfo | null>(null);
  const [systemDark, setSystemDark] = useState(false);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  // the open workspaces (projects and single files), in the order they were opened: one below the other in the sidebar
  const [workspaces, setWorkspaces] = useState<WorkspaceInfo[]>([]);
  /** Workspace chosen last (click on its summary or in its tree), used when no file is open */
  const [currentId, setCurrentId] = useState<number | null>(null);
  /** Highlighted row of the trees and file of the active tab: keys "<id>/<path>" */
  const [cursor, setCursor] = useState<string | null>(null);
  const [activePath, setActivePath] = useState<string | null>(null);
  const [prompt, setPrompt] = useState<PromptRequest | null>(null);
  const [question, setQuestion] = useState<(ConfirmRequest & { resolve: (v: string) => void }) | null>(null);
  /** Asks a question in a dialog of the app (it follows the theme, the Windows message box does not) */
  const ask = useCallback((req: ConfirmRequest) => new Promise<string>((resolve) => setQuestion({ ...req, resolve })), []);
  const [unsaved, setUnsaved] = useState<{ files: UnsavedFile[]; resolve: (a: UnsavedAnswer) => void } | null>(null);
  const [dirty, setDirty] = useState(false);
  const [activeDirty, setActiveDirty] = useState(false);
  const [history, setHistory] = useState({ undo: false, redo: false });
  // zoom of the preview: automatic at every start, changed by hand only for this session
  const [previewZoom, setPreviewZoom] = useState(0);
  const editor = useRef<EditorAreaHandle>(null);
  /** Expanded folders of each workspace */
  const [expanded, setExpanded] = useState<Record<number, Set<string>>>({});
  const [exportStage, setExportStage] = useState<ExportStage | 'start' | null>(null);
  /** Warnings of the last PDF (or print preview) of a workspace */
  const [exportWarnings, setExportWarnings] = useState<{ id: number; list: WarningInfo[] } | null>(null);
  /** Warnings of the files open in the editor, from their current text (they replace those read from the disk); by key */
  const [liveWarnings, setLiveWarnings] = useState<Map<string, WarningInfo[]>>(new Map());
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [showSettings, setShowSettings] = useState(false);
  /** Workspace of the open print panel */
  const [printId, setPrintId] = useState<number | null>(null);
  const [showFixAll, setShowFixAll] = useState(false);
  const [fixing, setFixing] = useState(false);
  const [printPage, setPrintPage] = useState<PrintPage>('document');
  // print preview: the PDF made from the settings of the print panel
  const [preview, setPreview] = useState<{ pdf: Uint8Array; pages: number; name: string } | null>(null);
  const [warningsOpen, setWarningsOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(280);
  // smallest width of the file column: the "Open the folder as a project" button at its natural width (measured on a
  // hidden copy, so also when only projects are open, and again when the language changes), with its margins
  const [sidebarMin, setSidebarMin] = useState(180);
  const sidebar = useRef<HTMLElement>(null);
  const sideProbe = useRef<HTMLButtonElement>(null);
  const sidebarMinRef = useRef(sidebarMin);
  sidebarMinRef.current = sidebarMin;
  const wsRef = useRef<WorkspaceInfo[]>([]);
  const byId = useCallback((id: number | null | undefined) => wsRef.current.find((w) => w.id === id) ?? null, []);

  const lang: Language = !settings || !system ? 'en' : settings.language === 'system' ? system.language : settings.language;
  const t = useCallback((key: Parameters<typeof translate>[1], ...a: (string | number)[]) => translate(lang, key, ...a), [lang]);
  const theme = !settings || settings.theme === 'system' ? (systemDark ? 'dark' : 'light') : settings.theme;

  /** The workspace of the active file, else the one chosen last: warnings panel, Ctrl+Q */
  const activeId = activePath ? splitKey(activePath).ws : currentId;
  const ws = workspaces.find((w) => w.id === activeId) ?? null;
  const printWs = workspaces.find((w) => w.id === printId) ?? null;

  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => {
    const file = activePath ? ` · ${baseName(activePath)}` : '';
    document.title = ws ? `${dirty ? '● ' : ''}${ws.title}${file} — BindMD` : workspaces.length ? `${dirty ? '● ' : ''}BindMD` : 'BindMD';
  }, [ws, workspaces.length, activePath, dirty]);

  const toast = useCallback((x: ToastInput) => {
    const id = Date.now() + Math.random();
    setToasts((all) => [...all.filter((y) => !x.key || y.key !== x.key), { ...x, id }]);
    // information and successes go away by themselves, after 5 to 10 seconds depending on how much there is to read;
    // warnings (orange) and errors (red) stay until a button is clicked
    if (!x.sticky && (x.kind === 'info' || x.kind === 'success')) {
      const chars = x.title.length + (x.text?.length ?? 0);
      setTimeout(() => setToasts((all) => all.filter((y) => y.id !== id)), Math.min(10000, Math.max(5000, 3000 + 60 * chars)));
    }
  }, []);
  const dismiss = (id: number) => setToasts((all) => all.filter((y) => y.id !== id));

  /** File to open in the editor once it is there (it mounts with the first workspace) */
  const pendingOpen = useRef<string | null>(null);

  /** Shows a workspace: a new one goes below the others, one already open is updated (expanded folders kept). */
  const showWorkspace = useCallback((next: WorkspaceInfo) => {
    const prev = wsRef.current.find((w) => w.id === next.id);
    // a Markdown file that was opened (start screen, recent list, command line) goes to the editor, even when it
    // opened its folder as a project
    const sep = next.root.includes('\\') ? '\\' : '/';
    const opened = next.target !== prev?.target && /\.(md|txt)$/i.test(next.target) && next.target.startsWith(next.root + sep)
      ? next.target.slice(next.root.length + 1).split(sep).join('/') : null;
    wsRef.current = prev ? wsRef.current.map((w) => (w.id === next.id ? next : w)) : [...wsRef.current, next];
    setWorkspaces(wsRef.current);
    if (!prev) {
      setExpanded((all) => ({ ...all, [next.id]: new Set(countNodes(next.tree) <= EXPAND_ALL_LIMIT ? allDirs(next.tree) : []) }));
      setCurrentId(next.id);
      // otherwise the first file of the PDF opens by itself (README.md, or the single file)
      const rel = opened ?? next.files[0];
      pendingOpen.current = rel ? keyOf(next.id, rel) : null;
    } else if (opened) {
      pendingOpen.current = keyOf(next.id, opened);
    }
    void api.getSettings().then(setSettings); // the recent list changed in the main process
  }, []);

  useEffect(() => {
    const key = pendingOpen.current;
    if (!key || !editor.current) return;
    pendingOpen.current = null;
    void editor.current.open(key).catch(() => {});
  }, [workspaces]);

  const openError = useCallback((path: string, message: string) => {
    toast({ kind: 'error', title: translate(lang, 'openError', path, message) });
  }, [lang, toast]);

  /**
   * Handles the unsaved changes of the files of these workspaces (all when not given): a dialog lists them by project
   * and folder; the chosen ones are saved. False if the user cancels or a file could not be saved. `only`: just these
   * files (paths from the root).
   */
  const guard = useCallback(async (ids?: number[], only?: string[]) => {
    const ed = editor.current;
    if (!ed) return true;
    const keys = ed.dirtyKeys().filter((k) => (!ids || ids.includes(splitKey(k).ws)) && (!only || only.includes(splitKey(k).rel)));
    if (!keys.length) return true;
    const files = keys.map((key) => {
      const { ws: id, rel } = splitKey(key);
      return { key, rel, project: byId(id)?.title ?? '' };
    });
    const answer = await new Promise<UnsavedAnswer>((resolve) => setUnsaved({ files, resolve }));
    setUnsaved(null);
    if (!answer) return false;
    return answer.length ? ed.saveKeys(answer) : true;
  }, [byId]);

  /** A write of BindMD into a workspace: open files take it as an edit, not as a change made by another program */
  const own = useCallback(<T,>(id: number, run: () => Promise<T>): Promise<T> => (editor.current ? editor.current.ownWrite(id, run) : run()), []);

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

  const run = useCallback(async (p: () => Promise<WorkspaceInfo | null>, path?: string) => {
    try {
      const next = await p();
      if (next) showWorkspace(next);
    } catch (e) {
      openError(path ?? '', errorText(e));
    }
  }, [showWorkspace, openError]);

  const openFile = useCallback(() => run(() => api.openDialog('file', activeId ?? undefined)), [run, activeId]);
  const openFolder = useCallback(() => run(() => api.openDialog('folder', activeId ?? undefined)), [run, activeId]);
  /** Menu of "Save": the files of the current project (or the single file), then all the open files */
  const saveGroups = (): SaveGroup[] => {
    const keys = editor.current?.dirtyKeys() ?? [];
    const ws = workspaces.find((w) => w.id === activeId);
    const groups: SaveGroup[] = [];
    if (ws) groups.push({ label: t(ws.singleFile ? 'saveSingleItem' : 'saveProjectItem', ws.singleFile ? ws.target.split(/[\\/]/).pop() ?? ws.title : ws.title),
      keys: keys.filter((k) => splitKey(k).ws === ws.id) });
    groups.push({ label: t('saveAllItem'), keys });
    return groups;
  };
  const removeRecent = useCallback((path: string) => void api.removeRecent(path).then(setSettings), []);
  const openPath = useCallback((path: string, asProject?: boolean) => run(() => api.openPath(path, asProject), path), [run]);
  const refresh = useCallback(async (id: number) => {
    try { showWorkspace(await api.reload(id)); } catch { /* closed meanwhile, or the single file is gone */ }
  }, [showWorkspace]);

  /** Takes a workspace away from the window (its tabs close without asking: the caller handled the changes) */
  const drop = useCallback((id: number) => {
    editor.current?.closeKeys(editor.current.openKeys().filter((k) => splitKey(k).ws === id));
    void api.close(id);
    wsRef.current = wsRef.current.filter((w) => w.id !== id);
    setWorkspaces(wsRef.current);
    setExpanded((all) => { const n = { ...all }; delete n[id]; return n; });
    setCurrentId((c) => (c === id ? wsRef.current.at(-1)?.id ?? null : c));
    setExportWarnings((x) => (x?.id === id ? null : x));
    setLiveWarnings((m) => new Map([...m].filter(([k]) => splitKey(k).ws !== id)));
    setPrintId((p) => (p === id ? null : p));
  }, []);

  /** "Close" of a project summary (Ctrl+Q: the project of the active file) */
  const close = useCallback(async (id: number) => {
    if (!(await guard([id]))) return;
    drop(id);
  }, [guard, drop]);

  // Files opened from outside (second instance), changes on disk, closing the window
  useEffect(() => api.onOpenRequest((path, asProject) => void openPath(path, asProject)), [openPath]);
  useEffect(() => {
    // changes come in bursts: one reload per workspace after 200 ms of quiet
    const timers = new Map<number, ReturnType<typeof setTimeout>>();
    return api.onFilesChanged((id) => {
      clearTimeout(timers.get(id));
      timers.set(id, setTimeout(() => {
        timers.delete(id);
        void refresh(id);
        void editor.current?.filesChanged();
      }, 200));
    });
  }, [refresh]);
  useEffect(() => api.onCloseRequest(async () => { if (await guard()) api.closeWindow(); }), [guard]);

  // ---------- Trees: open, context menu (new file, new folder, rename, delete, expand / collapse all) ----------

  const openInEditor = useCallback((key: string, focus = true) => {
    editor.current?.open(key, '', focus).catch((e) => toast({ kind: 'error', title: errorText(e) }));
  }, [toast]);

  const setExpandedOf = useCallback((id: number, f: (s: Set<string>) => Set<string>) => {
    setExpanded((all) => ({ ...all, [id]: f(all[id] ?? new Set()) }));
  }, []);

  /** Rename of the file of a single-file workspace: it opens again under the new name */
  const renameSingle = useCallback(async (w: WorkspaceInfo) => {
    const rel = w.files[0];
    if (!rel) return;
    const dot = rel.lastIndexOf('.');
    setPrompt({
      title: translate(lang, 'renameTo', rel),
      initial: rel,
      selectTo: dot > 0 ? dot : rel.length,
      submit: async (name) => {
        if (!(await guard([w.id]))) return null;
        try {
          const to = await api.renameEntry(keyOf(w.id, rel), name);
          drop(w.id);
          void openPath(absOf(w, splitKey(to).rel), false);
          return null;
        } catch (e) { return errorText(e); }
      },
    });
  }, [lang, guard, drop, openPath]);

  /** Actions of a tree: new file, new folder (in the folder of `node`, or in the root), rename, delete, expand / collapse all. */
  const treeAction = useCallback(async (id: number, node: TreeNode | null, action: TreeAction) => {
    const current = byId(id);
    if (!current) return;
    if (action === 'expandAll') { setExpandedOf(id, () => new Set(allDirs(current.tree))); return; }
    if (action === 'collapseAll') { setExpandedOf(id, () => new Set()); return; }
    if (current.singleFile) { if (action === 'rename') void renameSingle(current); return; }
    const dir = !node ? '' : node.kind === 'dir' ? node.path : dirOf(node.path);
    if (action === 'newFile' || action === 'newFolder') {
      const kind = action === 'newFile' ? 'file' : 'folder';
      setPrompt({
        title: translate(lang, kind === 'file' ? 'newFileName' : 'newFolderName'),
        initial: kind === 'file' ? '.md' : '',
        selectTo: 0,
        submit: async (name) => {
          try {
            const created = await api.createEntry(keyOf(id, dir), name, kind);
            await refresh(id);
            if (dir) setExpandedOf(id, (s) => new Set(s).add(dir));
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
            const from = keyOf(id, node.path);
            const to = await api.renameEntry(from, name);
            editor.current?.renamed(from, to);
            await refresh(id);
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
        const key = keyOf(id, node.path);
        await api.trashEntry(key);
        editor.current?.removed(key);
        await refresh(id);
      } catch (e) {
        toast({ kind: 'error', title: errorText(e) });
      }
    }
  }, [lang, byId, refresh, openInEditor, toast, ask, setExpandedOf, renameSingle]);

  const treeMenu = useCallback(async (id: number, node: TreeNode | null, at?: { x: number; y: number }) => {
    const w = byId(id);
    if (!w) return;
    setCurrentId(id);
    // single file: only Rename and Show in folder on the file
    if (w.singleFile && !node) return;
    const kind = w.singleFile ? 'single' : node ? node.kind : 'root';
    const action = await api.treeMenu(keyOf(id, node?.path ?? ''), kind, at);
    if (action) void treeAction(id, node, action);
  }, [byId, treeAction]);

  const changeSettings = useCallback((patch: Partial<AppSettings>) => {
    void api.setSettings(patch).then(setSettings);
  }, []);

  // ---------- print panel ----------

  /**
   * Opens the print panel of a workspace: the one given, else that of the file in the editor; with no file open and
   * several workspaces the user chooses.
   */
  const openPrint = useCallback(async (page: PrintPage, id?: number) => {
    let target = id ?? (activePath ? splitKey(activePath).ws : wsRef.current.length === 1 ? wsRef.current[0].id : null);
    if (target === null) {
      if (!wsRef.current.length) return;
      const answer = await ask({
        title: translate(lang, 'ppTitle'),
        message: translate(lang, 'printWhich'),
        choices: wsRef.current.map((w) => ({ label: w.title, value: String(w.id), sub: w.singleFile ? w.target : w.root })),
        buttons: [{ label: translate(lang, 'cancel'), value: 'cancel' }],
        cancel: 'cancel',
      });
      if (answer === 'cancel') return;
      target = Number(answer);
    }
    setPrintPage(page);
    setPrintId(target);
  }, [activePath, ask, lang]);

  const generatePdf = useCallback(async (values?: PrintSettings) => {
    const id = printId;
    if (id === null || exportStage) return;
    // the PDF is made from the files on disk: unsaved changes are saved first (or left out, if the user says so)
    if (!(await guard([id]))) return;
    // conflicts left by a merge: both versions would be printed
    const conflicts = await api.conflicts(id).catch(() => []);
    if (conflicts.length) {
      const answer = await ask({
        title: translate(lang, 'saveConflictsTitle'), message: translate(lang, 'pdfConflictsText'),
        items: conflicts.map((c) => `${c.file} (${c.count})`),
        buttons: [{ label: translate(lang, 'generateAnyway'), value: 'go' }, { label: translate(lang, 'cancel'), value: 'cancel', primary: true }],
        cancel: 'cancel',
      });
      if (answer !== 'go') return;
    }
    setExportStage('start');
    let r: ExportOutcome;
    try {
      r = await api.exportPdf(id, values);
    } catch (e) {
      r = { status: 'error', message: String((e as Error).message ?? e) };
    }
    setExportStage(null);
    if (r.status === 'saved') {
      setExportWarnings({ id, list: r.warnings });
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
  }, [printId, exportStage, lang, toast, guard, ask]);

  // Configuration sources that disagree: offered once per set of sources, the warning stays in the list
  const alignOffered = useRef(new Set<string>());
  useEffect(() => {
    for (const w of workspaces) {
      if (!w.configMisaligned) continue;
      const key = `${w.root}|${w.configSources.join('|')}`;
      if (alignOffered.current.has(key)) continue;
      alignOffered.current.add(key);
      toast({
        kind: 'warning',
        title: translate(lang, 'configMisaligned', w.configSources.join(', ')),
        text: translate(lang, 'configMisalignedText'),
        actions: [{
          label: translate(lang, 'alignConfig'),
          run: () => void (async () => {
            if (!(await guard([w.id]))) return;
            try {
              showWorkspace(await own(w.id, () => api.alignConfig(w.id)));
              toast({ kind: 'success', title: translate(lang, 'configAligned') });
            } catch (e) {
              toast({ kind: 'error', title: errorText(e) });
            }
          })(),
        }],
      });
    }
  }, [workspaces, lang, toast, guard, showWorkspace, own]);

  /** A PDF was saved (Save PDF… of the print preview): message with Open and Show in folder */
  const pdfSaved = useCallback((path: string, title: string) => {
    toast({
      kind: 'success', title, text: path,
      actions: [
        { label: translate(lang, 'openPdf'), run: () => void api.openFile(path) },
        { label: translate(lang, 'showInFolder'), run: () => void api.revealFile(path) },
      ],
    });
  }, [lang, toast]);

  /** "Save settings": into the configuration; a project without one asks where to create it */
  const saveSettings = useCallback(async (values: PrintSettings): Promise<boolean> => {
    const w = byId(printId);
    if (!w) return false;
    // the configuration files are written on disk (bindmd.yaml, blocks in Markdown files): their unsaved changes first
    const configFiles = [...w.configSources, 'bindmd.yaml', ...(w.print.blockFile ? [w.print.blockFile] : [])];
    if (!(await guard([w.id], configFiles))) return false;
    try {
      let r = await own(w.id, () => api.saveSettings(w.id, values));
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
        r = await own(w.id, () => api.saveSettings(w.id, values, answer === 'yaml' ? { kind: 'yaml' } : { kind: 'block', file: file! }));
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
  }, [printId, byId, lang, toast, ask, guard, showWorkspace, own]);

  /** "Fix all" of the warnings panel: the kinds chosen, in every file of the project (open files with unsaved changes in the editor) */
  const fixAll = useCallback(async (id: number, files: string[], kinds: string[]) => {
    setFixing(true);
    try {
      const texts: Record<string, string> = {};
      for (const [key, text] of Object.entries(editor.current?.dirtyTexts() ?? {})) {
        const s = splitKey(key);
        if (s.ws === id) texts[s.rel] = text;
      }
      const r = await api.fixAll(id, files, kinds, texts);
      if (r.status === 'done') {
        for (const [rel, text] of Object.entries(r.texts)) editor.current?.setText(keyOf(id, rel), text);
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
    const id = printId;
    if (id === null) return;
    // the block is written in (or removed from) a Markdown file: unsaved changes of the open files first
    if (!(await guard([id]))) return;
    try {
      const r = await own(id, () => api.moveConfig(id, to));
      if (r.status === 'saved') {
        showWorkspace(r.ws);
        toast({ kind: 'success', title: translate(lang, 'ppMoved', r.files.join(', ')) });
      } else if (r.status === 'error') toast({ kind: 'error', title: translate(lang, 'ppMoveFailed'), text: r.message });
    } catch (e) {
      toast({ kind: 'error', title: translate(lang, 'ppMoveFailed'), text: errorText(e) });
    }
  }, [printId, lang, toast, guard, showWorkspace, own]);

  /** "Print preview": the whole PDF with the settings shown in the panel */
  const printPreview = useCallback(async (values: PrintSettings) => {
    const id = printId;
    if (id === null || exportStage) return;
    if (!(await guard([id]))) return;
    setExportStage('start');
    try {
      const r = await api.printPreview(id, values);
      if (r.status === 'ready') {
        setExportWarnings({ id, list: r.warnings });
        setPreview({ pdf: r.pdf, pages: r.pages, name: r.name });
      } else {
        toast({ kind: 'error', title: translate(lang, 'previewFailed'), text: r.message });
      }
    } catch (e) {
      toast({ kind: 'error', title: translate(lang, 'previewFailed'), text: errorText(e) });
    } finally {
      setExportStage(null);
    }
  }, [printId, exportStage, guard, lang, toast]);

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
    setPrintId(null);
  }, [ask, lang]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'o') { e.preventDefault(); void (e.shiftKey ? openFolder() : openFile()); }
      else if (k === 'p' && !e.shiftKey && wsRef.current.length) { e.preventDefault(); void openPrint('document'); }
      else if (k === ',') { e.preventDefault(); setShowSettings(true); }
      else if (k === 'q' && !e.shiftKey && activeId !== null) { e.preventDefault(); void close(activeId); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openFile, openFolder, openPrint, close, activeId]);

  // Files and folders dropped on the window
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
    const enter = (e: DragEvent) => { if (hasFiles(e)) { depth++; setDragging(true); } };
    const leave = (e: DragEvent) => { if (hasFiles(e) && --depth <= 0) { depth = 0; setDragging(false); } };
    // only files from outside: drags inside the interface (files of the print panel) keep their own drop effect
    const over = (e: DragEvent) => { if (!hasFiles(e)) return; e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      // every file or folder dropped opens, each beside the others
      for (const file of Array.from(e.dataTransfer?.files ?? [])) {
        const path = api.pathForFile(file);
        if (path) void openPath(path);
      }
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragleave', leave);
    window.addEventListener('dragover', over);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', onDrop);
    };
  }, [openPath]);

  // Sidebar width, dragged with the splitter
  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const target = e.currentTarget as HTMLElement;
    target.classList.add('dragging');
    const move = (ev: MouseEvent) => setSidebarWidth(Math.max(sidebarMinRef.current, Math.min(600, ev.clientX)));
    const up = () => {
      target.classList.remove('dragging');
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  const toggle = useCallback((id: number, path: string) => setExpandedOf(id, (s) => {
    const n = new Set(s);
    if (n.has(path)) n.delete(path); else n.add(path);
    return n;
  }), [setExpandedOf]);

  // warnings of the workspace of the active file. File checks (markdownlint, links) come from the workspace or from the
  // editor; the others from the last PDF, if any
  const warnings = useMemo(() => {
    if (!ws) return [];
    const isCheck = (w: WarningInfo) => w.source === 'lint' || w.source === 'links';
    const live = new Map<string, WarningInfo[]>();
    for (const [key, list] of liveWarnings) {
      const s = splitKey(key);
      if (s.ws === ws.id) live.set(s.rel, list.map((w) => ({ ...w, file: s.rel })));
    }
    const general = (exportWarnings?.id === ws.id ? exportWarnings.list : ws.warnings).filter((w) => !isCheck(w));
    const checks = ws.warnings.filter((w) => isCheck(w) && !(w.file && live.has(w.file)));
    // print order: general warnings first, then the files as in the PDF (the others after, by name), then the lines
    const order = new Map(ws.files.map((f, i) => [f, i]));
    const rank = (w: WarningInfo) => (!w.file ? -1 : order.get(w.file) ?? order.size);
    return [...general, ...checks, ...[...live.values()].flat()]
      .map((w, i) => ({ w, i }))
      .sort((a, b) => rank(a.w) - rank(b.w) || (a.w.file && b.w.file && rank(a.w) === order.size ? a.w.file.localeCompare(b.w.file) : 0)
        || (a.w.line ?? 0) - (b.w.line ?? 0) || (a.w.column ?? 0) - (b.w.column ?? 0) || a.i - b.i)
      .map((x) => x.w);
  }, [exportWarnings, ws, liveWarnings]);
  const errors = warnings.filter((w) => w.severity === 'error').length;
  /** The warning with the key of its file, for the editor */
  const withKey = (w: WarningInfo): WarningInfo => (ws && w.file ? { ...w, file: keyOf(ws.id, w.file) } : w);

  const configLabel = (w: WorkspaceInfo) => {
    const name = (p?: string) => (p ?? '').split(/[\\/]/).pop() ?? '';
    if (w.configSources.length > 1) return t('configMany', w.configSources.join(', '));
    switch (w.config.kind) {
      case 'yaml': return t('configYaml');
      case 'comment': return t('configComment', name(w.config.path));
      case 'external': return t('configExternal', name(w.config.path));
      default: return t('configNone');
    }
  };

  useLayoutEffect(() => {
    const p = sideProbe.current, a = sidebar.current;
    if (!p || !a) return;
    const head = getComputedStyle(a.querySelector('.ws-head') ?? a);
    const min = Math.ceil(p.getBoundingClientRect().width + parseFloat(head.paddingLeft || '0') + parseFloat(head.paddingRight || '0')
      + (a.offsetWidth - a.clientWidth));
    if (min !== sidebarMinRef.current) setSidebarMin(min);
  });

  if (!settings || !system) return null;

  const stageIndex = exportStage === 'start' ? -1 : exportStage ? STAGES.indexOf(exportStage) : -2;
  const any = workspaces.length > 0;
  const selected = cursor ?? activePath;

  return (
    <LanguageContext.Provider value={lang}>
      <div className="app">
        <div className="toolbar">
          <RecentButton kind="file" icon={<IconMarkdown />} label={t('openFile')} title="Ctrl+O" recent={settings.recent}
            onOpen={() => void openFile()} onOpenRecent={(p) => void openPath(p)} onRemove={removeRecent} />
          <RecentButton kind="folder" icon={<IconFolder />} label={t('openFolder')} title="Ctrl+Shift+O" recent={settings.recent}
            onOpen={() => void openFolder()} onOpenRecent={(p) => void openPath(p)} onRemove={removeRecent} />
          {any && <>
            <span className="sep" />
            <SaveButton icon={<IconSave />} label={t('save')} title={`${t('saveTip')} (Ctrl+S)`} disabled={!activeDirty} anyDirty={dirty}
              groups={saveGroups} onSave={() => void editor.current?.saveActive()} onSaveKeys={(keys) => void editor.current?.saveMany(keys)} />
            <HistoryButton kind="undo" icon={<IconUndo />} title={`${t('undo')} (Ctrl+Z)`} disabled={!history.undo}
              steps={() => editor.current?.historySteps().undo ?? []} run={(n) => editor.current?.undo(n)} />
            <HistoryButton kind="redo" icon={<IconRedo />} title={`${t('redo')} (Ctrl+Y)`} disabled={!history.redo}
              steps={() => editor.current?.historySteps().redo ?? []} run={(n) => editor.current?.redo(n)} />
          </>}
          <span className="spacer" />
          <button className="btn primary" onClick={() => void openPrint('document')} disabled={!any} title={t('printTip')}><IconPrint />{t('print')}</button>
          <button className="btn icon" onClick={() => setShowSettings(true)} title={`${t('settings')} (Ctrl+,)`}><IconGear /></button>
        </div>

        <div className="body" style={{ ['--sidebar-width' as string]: `${any ? Math.max(sidebarWidth, sidebarMin) : 0}px` }}>
          {any ? (
            <aside className="sidebar" ref={sidebar}>
              <button className="btn small side-probe" ref={sideProbe} tabIndex={-1} aria-hidden><IconFolder />{t('openAsProject')}</button>
              {workspaces.map((w) => {
                const sel = selected && splitKey(selected).ws === w.id ? splitKey(selected).rel : null;
                const act = activePath && splitKey(activePath).ws === w.id ? splitKey(activePath).rel : null;
                return (
                  <section key={w.id} className={`ws-section${w.id === activeId && workspaces.length > 1 ? ' current' : ''}`}
                    onMouseDown={() => setCurrentId(w.id)}>
                    <div className="ws-head" title={w.singleFile ? undefined : t('wsHeadTip')}
                      onDoubleClick={(e) => {
                        if ((e.target as HTMLElement).closest('button')) return;
                        if (!w.singleFile) void openPrint('document', w.id);
                      }}>
                      <div className="ws-kind">
                        <span>{t(w.singleFile ? 'singleFile' : 'project')}</span>
                        <span className="ws-actions">
                          {!w.singleFile && <>
                            <button className="row-btn" title={t('treeNewFileRoot')} onClick={() => void treeAction(w.id, null, 'newFile')}><IconNewFile /></button>
                            <button className="row-btn" title={t('treeNewFolderRoot')} onClick={() => void treeAction(w.id, null, 'newFolder')}><IconNewFolder /></button>
                          </>}
                          <button className="row-btn ws-close" title={t(w.singleFile ? 'closeSingle' : 'closeWorkspace')}
                            onClick={() => void close(w.id)}><IconClose /></button>
                        </span>
                      </div>
                      <div className="ws-title" title={w.root}>{w.title}</div>
                      <div className="ws-meta">
                        {[w.version, w.files.length === 1 ? t('fileInPdf') : t('filesInPdf', w.files.length)].filter(Boolean).join(' · ')}
                      </div>
                      <div className="ws-meta" title={configLabel(w)}>{configLabel(w)}</div>
                      {w.singleFile && (
                        <button className="btn small" onClick={() => void openPath(w.target, true)} title={t('openAsProjectHint')}>
                          <IconFolder />{t('openAsProject')}
                        </button>
                      )}
                    </div>
                    <Tree nodes={w.tree} selected={sel} active={act} expanded={expanded[w.id] ?? new Set()}
                      onSelect={(n) => setCursor(keyOf(w.id, n.path))}
                      onActivate={(n, focus) => { if (n.kind !== 'dir') openInEditor(keyOf(w.id, n.path), focus); }}
                      onToggle={(p) => toggle(w.id, p)} onContextMenu={(n, at) => void treeMenu(w.id, n, at)}
                      onAction={(n, a) => void treeAction(w.id, n, a)} openMuted={settings.treeOpenOtherFolders}
                      showOther={settings.treeShowOtherFiles} />
                    {w.treeTruncated && <div className="tree-note">{t('treeTruncated')}</div>}
                  </section>
                );
              })}
            </aside>
          ) : <div />}
          {any ? <div className="splitter" onMouseDown={startResize} /> : <div />}

          <main className="main">
            {!any && (
              <div className="welcome-scroll"><div className="welcome">
                <h1>{t('welcomeTitle')}</h1>
                <p>{t('welcomeText')}</p>
                <div className="actions">
                  <button className="btn" onClick={openFile}><IconMarkdown />{t('openFile')}</button>
                  <button className="btn" onClick={openFolder}><IconFolder />{t('openFolder')}</button>
                  <span className="sep" />
                  <button className="btn" onClick={() => void run(() => api.createNew('file'))} title={t('newFileTip')}><IconNewFile />{t('newFile')}</button>
                  <button className="btn" onClick={() => void run(() => api.createNew('project'))} title={t('newProjectTip')}><IconNewFolder />{t('newProject')}</button>
                </div>
                {settings.recent.length > 0 && <>
                  <h2>{t('recent')}</h2>
                  <ul className="recent">
                    {settings.recent.map((r) => (
                      <li key={r.path} onClick={() => void openPath(r.path)} title={r.path}>
                        {r.kind === 'folder' ? <IconFolder /> : <IconMarkdown />}
                        <div className="r-text">
                          <div className="r-title">{r.title}</div>
                          <div className="r-path">{r.path}</div>
                        </div>
                        <button className="btn icon small r-remove" title={t('removeRecent')}
                          onClick={(e) => { e.stopPropagation(); removeRecent(r.path); }}>
                          <IconClose />
                        </button>
                      </li>
                    ))}
                  </ul>
                </>}
              </div></div>
            )}
            {any && (
              <EditorArea ref={editor} workspaces={workspaces} settings={settings} lang={lang}
                dark={theme === 'dark'} toast={toast}
                onActiveChange={(p) => { setActivePath(p); setCursor(null); if (p) setCurrentId(splitKey(p).ws); }}
                onDirtyChange={(d, a) => { setDirty(d); setActiveDirty(a); api.setDirty(d); }}
                onHistoryChange={(h) => setHistory((o) => (o.undo === h.undo && o.redo === h.redo ? o : h))}
                previewZoom={previewZoom} onZoomChange={setPreviewZoom}
                onFontSize={(px) => changeSettings({ editorFontSize: px })}
                ask={ask}
                onOpenSingle={(key) => {
                  const { ws: id, rel } = splitKey(key);
                  const w = byId(id);
                  if (w) void openPath(absOf(w, rel), false);
                }}
                onLiveWarnings={(key, found) => setLiveWarnings((m) => new Map(m).set(key, found))} />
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
              {workspaces.length > 1 && <span className="warnings-ws">· {ws.title}</span>}
              {warnings.some((w) => w.fix && w.file) && (
                <button className="btn small fix-all-btn" title={t('fixAllTip')}
                  onClick={(e) => { e.stopPropagation(); setShowFixAll(true); }}>{t('fixAll')}</button>
              )}
              <span className="spacer" />
              <button className="btn small" title={t('warningsSettingsTip')}
                onClick={(e) => { e.stopPropagation(); void openPrint('warnings', ws.id); }}><IconGear />{t('warningsSettings')}</button>
            </div>
            {warningsOpen && warnings.length > 0 && (
              <div className="warnings-list">
                {warnings.map((w, i) => (
                  <div key={i} className={`warning ${w.severity}`}>
                    <span className="line-no">{w.line ?? ''}</span>
                    <span className="sev">●</span>
                    {w.file && /\.(md|txt)$/i.test(w.file)
                      ? <button className="where link" title={t('lintGoTo')}
                        onClick={() => void editor.current?.reveal(keyOf(ws.id, w.file!), w.line, w.column)}>
                        {w.file}{w.rule ? ` ${w.rule}` : ''}
                      </button>
                      : <span className="where">{w.file ?? ''}</span>}
                    <span className="text">{warningText(lang, w)}</span>
                    {/* one column per button: "Turn off" stays in its column when there is no "Fix" */}
                    <span className="action">
                      {w.fix && (
                        <button className="btn small" title={t('lintFixTip')} onClick={() => void editor.current?.fixWarning(withKey(w))}>{t('lintFix')}</button>
                      )}
                    </span>
                    <span className="action">
                      {w.source === 'lint' && w.rule && w.line && (
                        <button className="btn small" title={t('lintDisableTip', ws.lintMarkers.start, ws.lintMarkers.stop)}
                          onClick={() => void editor.current?.disableWarning(withKey(w))}>{t('lintDisable')}</button>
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
              <div className="dialog-head">{printWs?.title}</div>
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
          <FixAllDialog warnings={warnings} lang={lang} busy={fixing} onFix={(f, k) => void fixAll(ws.id, f, k)} onClose={() => setShowFixAll(false)} />
        )}
        {printWs && (
          <PrintPanel key={printWs.id} ws={printWs} busy={!!exportStage} initialPage={printPage} saveAll={settings?.printSaveAll ?? true}
            onSaveAll={(all) => void changeSettings({ printSaveAll: all })} onMove={(to) => void moveSettings(to)} onSave={saveSettings} onPreview={(v) => void printPreview(v)}
            onGenerate={(v) => void generatePdf(v)} onClose={(d) => void closePrint(d)} />
        )}
        {preview && <PrintPreview pdf={preview.pdf} pages={preview.pages} name={preview.name} onSave={() => void savePreview()} onClose={closePreview} />}

        {showSettings && (
          <SettingsDialog settings={settings} version={system.version} platform={system.platform} onChange={changeSettings} onClose={() => setShowSettings(false)} />
        )}

        <div className="toasts">
          {toasts.map((x) => (
            <div key={x.id} className={`toast ${x.kind}${x.strong ? ' strong' : ''}`}>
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
        {unsaved && <UnsavedDialog files={unsaved.files} onAnswer={unsaved.resolve} />}

        {dragging && <div className="drop-hint" />}
      </div>
    </LanguageContext.Provider>
  );
}

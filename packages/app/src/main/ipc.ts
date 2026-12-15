// Handlers for the calls of the interface (window.bindmd, see src/preload).
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, nativeTheme, shell, type MenuItemConstructorOptions } from 'electron';
import { constants as fsConstants } from 'node:fs';
import { copyFile, mkdir, readdir, rmdir, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, join, relative, sep } from 'node:path';
import {
  alignConfig, blockingProblems, checkFile, ConfigTargetNeeded, countConflictMarkers, defaultLintRules, defaultPdfName, ExportBlocked, exportPdf, formatMarkdown, pdfFolder,
  BINDMD_MARKERS, fixFile, moveConfig, readMarkdownlintFile, renderPreview, saveConfig, settingsFrom, withSettings, writeMarkers, type ConfigTarget, type MarkerStyle, type Project,
} from '@bindmd/core';
import { configComments, configIntro } from '../shared/configComments.js';
import type {
  AppSettings, ExportOutcome, FileText, FixAllOutcome, ImagePick, Language, PrintPreviewOutcome, PrintSettings, SaveSettingsOutcome, SystemInfo, TabAction, TreeAction, TreeNode,
  WorkspaceInfo,
} from '../shared/types.js';
import { create, FileError, readText, renameEntry, trash, Watcher, writeText } from './files.js';
import { ElectronPrinter } from './printer.js';
import { resolveResources } from './resources.js';
import { addRecent, getSettings, removeRecent, setSettings } from './settings.js';
import { closeWorkspace, openIds, openWorkspace, projectOf, reloadWorkspace, WorkspaceError } from './workspace.js';
import { t } from '../shared/i18n.js';
import { warningText } from '../shared/warnings.js';
import { systemLanguage, uiLanguage } from './language.js';


export { systemLanguage, uiLanguage };

export function applyTheme() {
  nativeTheme.themeSource = getSettings().theme;
}

const watchers = new Map<number, Watcher>();
let windowRef: () => BrowserWindow | null = () => null;

/** Watches the folder of a workspace and tells the interface what changed (null: stops watching it). */
function watchWorkspace(id: number, root: string | null) {
  watchers.get(id)?.close();
  watchers.delete(id);
  if (root) watchers.set(id, new Watcher(root, (paths) => windowRef()?.webContents.send('files-changed', id, paths)));
}

/** A file of an open workspace, named by its key "<workspace>/<path from the root>" */
function fileOf(key: string): { id: number; project: Project; root: string; rel: string } {
  const i = key.indexOf('/');
  const id = Number(key.slice(0, i));
  const project = projectOf(id);
  return { id, project, root: project.root, rel: key.slice(i + 1) };
}

/** Errors with a code become messages in the interface language. */
function localized<T>(p: Promise<T>): Promise<T> {
  return p.catch((e) => {
    if (e instanceof WorkspaceError || e instanceof FileError) throw new Error(t(uiLanguage(), e.code));
    throw e;
  });
}

/** Opens a workspace (or reads again the one already open the same way) and records it among the recent ones. */
export async function open(path: string, asProject?: boolean): Promise<WorkspaceInfo> {
  const ws = await localized(openWorkspace(path, asProject));
  watchWorkspace(ws.id, ws.root);
  addRecent({ path: ws.target, kind: ws.target === ws.root ? 'folder' : 'file', title: ws.title });
  return ws;
}

/** Language of the comments of the configuration: the document's (it, en; any other: en) */
const docLanguage = (lang: string): Language => (lang.toLowerCase().startsWith('it') ? 'it' : 'en');

/** Comments and first lines BindMD wrote in the other language, to translate into `lang` */
function commentsFrom(lang: Language): { comments: Record<string, string>; intros: Record<string, string> } {
  const other: Language = lang === 'it' ? 'en' : 'it';
  return {
    comments: configComments(other),
    intros: { [configIntro(other, false)]: configIntro(lang, false), [configIntro(other, true)]: configIntro(lang, true) },
  };
}

let exporting = false;

/** "Generate PDF…": from the saved settings, or from those shown in the print panel (`values`, not saved). */
/** PDF of the last print preview, kept for "Save PDF…" (in memory: nothing is written to the project) */
let lastPreview: { pdf: Uint8Array; folder: string; name: string } | null = null;

/** Overlaps in the footer stop the export: the message lists them, in the language of the interface */
async function blockedMessage(project: Project): Promise<string | null> {
  const problems = await blockingProblems(project.config, project.root);
  return problems.length ? blockedText(problems) : null;
}
function blockedText(problems: { message: string; code?: string; args?: (string | number)[] }[]): string {
  const lang = uiLanguage();
  return `${t(lang, 'printBlocked')}\n${problems.map((p) => `• ${warningText(lang, { source: 'config', severity: 'error', ...p })}`).join('\n')}`;
}

/**
 * "Save as" dialog in the PDF folder of the settings. A folder that does not exist yet is made for the dialog and
 * removed again if the user cancels and it is still empty.
 */
async function askPdfPath(win: BrowserWindow, folder: string, name: string): Promise<string | null> {
  const lang = uiLanguage();
  // Automated interface tests (scripts/ui-shot.mjs, separate profile) cannot click the system dialog
  const testSave = process.env.BINDMD_USER_DATA && process.env.BINDMD_TEST_SAVE;
  if (testSave) return testSave;
  const made = await mkdir(folder, { recursive: true }).catch(() => undefined);
  const chosen = await dialog.showSaveDialog(win, {
    title: t(lang, 'savePdfTitle'), defaultPath: join(folder, name),
    filters: [{ name: 'PDF', extensions: ['pdf'] }], properties: ['showOverwriteConfirmation'],
  });
  if (chosen.canceled || !chosen.filePath) {
    if (made && !(await readdir(folder).catch(() => ['?'])).length) await rmdir(folder).catch(() => {});
    return null;
  }
  return /\.pdf$/i.test(chosen.filePath) ? chosen.filePath : `${chosen.filePath}.pdf`;
}

async function exportFromInterface(win: BrowserWindow, id: number, values?: PrintSettings): Promise<ExportOutcome> {
  const lang = uiLanguage();
  if (exporting) return { status: 'error', message: t(lang, 'exportRunning') };
  exporting = true;
  try {
    // Read the project again: configuration and files may have changed since it was opened
    const ws = await reloadWorkspace(id);
    const saved = projectOf(id);
    win.webContents.send('workspace', ws);
    const project = values ? await withSettings(saved, values as unknown as Record<string, unknown>) : saved;
    if (!project.files.length) return { status: 'error', message: t(lang, 'noFiles') };
    const blocked = await blockedMessage(project);
    if (blocked) return { status: 'error', code: 'blocked', message: blocked };

    const out = await askPdfPath(win, pdfFolder(project), defaultPdfName(project));
    if (!out) return { status: 'canceled' };

    const t0 = Date.now();
    const result = await exportPdf(project, new ElectronPrinter(), resolveResources(), {
      onProgress: (message, stage) => { if (!win.isDestroyed()) win.webContents.send('export-progress', stage, message); },
    });
    try {
      await writeFile(out, result.pdf);
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (code === 'EBUSY' || code === 'EPERM' || code === 'EACCES') {
        return { status: 'error', code: 'busy', message: t(lang, 'fileBusy', basename(out)) };
      }
      throw e;
    }
    if (getSettings().openPdfAfterExport) void shell.openPath(out);
    return {
      status: 'saved', path: out, pages: result.pages, seconds: (Date.now() - t0) / 1000,
      warnings: result.warnings.map((w) => ({ ...w })),
    };
  } catch (e) {
    if (e instanceof ExportBlocked) return { status: 'error', code: 'blocked', message: blockedText(e.problems) };
    const message = (e as Error).message ?? String(e);
    return { status: 'error', message, code: /pandoc/i.test(message) ? 'pandoc' : undefined };
  } finally {
    exporting = false;
  }
}

async function treeMenu(win: BrowserWindow, key: string, kind: TreeNode['kind'] | 'root' | 'single', at?: { x: number; y: number }): Promise<TreeAction | null> {
  const lang = uiLanguage();
  const action = await new Promise<TreeAction | null>((done) => {
    let chosen: TreeAction | null = null;
    const item = (label: Parameters<typeof t>[1], a: TreeAction): MenuItemConstructorOptions =>
      ({ label: t(lang, label), click: () => { chosen = a; } });
    // files BindMD does not open cannot be changed from here: only shown in their folder; the file of a single-file
    // workspace can be renamed; expand / collapse all act on the tree of the workspace clicked
    const items: MenuItemConstructorOptions[] = [];
    if (kind === 'single') items.push(item('menuRename', 'rename'), { type: 'separator' });
    else if (kind !== 'other') {
      items.push(item('menuNewFile', 'newFile'), item('menuNewFolder', 'newFolder'));
      if (kind !== 'root') items.push({ type: 'separator' }, item('menuRename', 'rename'), item('menuDelete', 'delete'));
      items.push({ type: 'separator' });
    }
    items.push(item('menuReveal', 'reveal'));
    if (kind !== 'single') items.push({ type: 'separator' }, item('menuExpandAll', 'expandAll'), item('menuCollapseAll', 'collapseAll'));
    // at the mouse, or (menu key) at the place given by the tree
    Menu.buildFromTemplate(items).popup({ window: win, ...(at ?? {}), callback: () => setTimeout(() => done(chosen), 0) });
  });
  if (action === 'reveal') {
    const f = fileOf(key);
    shell.showItemInFolder(join(f.root, f.rel));
    return null;
  }
  // the interface asks for the confirmation of a delete (its dialog follows the theme)
  return action;
}

/** Right click on a tab: close it, the others, all; open the file as a single file (when it is in a project). */
function tabMenu(win: BrowserWindow, count: number, single: boolean): Promise<TabAction | null> {
  const lang = uiLanguage();
  return new Promise((done) => {
    let chosen: TabAction | null = null;
    const item = (label: Parameters<typeof t>[1], a: TabAction, enabled = true): MenuItemConstructorOptions =>
      ({ label: t(lang, label), enabled, click: () => { chosen = a; } });
    Menu.buildFromTemplate([
      item('tabClose', 'close'),
      item('tabCloseOthers', 'closeOthers', count > 1),
      item('tabCloseAll', 'closeAll'),
      ...(single ? [{ type: 'separator' } as MenuItemConstructorOptions, item('tabOpenSingle', 'openSingle')] : []),
    ]).popup({ window: win, callback: () => setTimeout(() => done(chosen), 0) });
  });
}

let dirty = false;
let closing = false;

/** The window closes only after the interface has handled unsaved changes. */
export function guardClose(win: BrowserWindow) {
  win.on('close', (e) => {
    if (!dirty || closing) return;
    e.preventDefault();
    win.webContents.send('close-request');
  });
}

/** An image chosen for the document `rel`: its path from the document, whether it is in the project, its size. */
function imagePick(root: string, rel: string, abs: string): ImagePick {
  const fromRoot = relative(root, abs);
  const size = nativeImage.createFromPath(abs).getSize();   // 0 x 0 for SVG
  return {
    src: relative(join(root, dirname(rel)), abs).split(sep).join('/'),
    abs,
    inside: !!fromRoot && !fromRoot.startsWith('..') && !isAbsolute(fromRoot),
    ...(size.width && size.height ? { width: size.width, height: size.height } : {}),
  };
}

export function registerIpc(getWindow: () => BrowserWindow | null) {
  windowRef = getWindow;
  const win = () => {
    const w = getWindow();
    if (!w) throw new Error('no window');
    return w;
  };

  ipcMain.handle('system', (): SystemInfo => ({
    language: systemLanguage(),
    dark: nativeTheme.shouldUseDarkColors,
    version: app.getVersion(),
    platform: process.platform,
  }));
  ipcMain.handle('settings:get', () => getSettings());
  ipcMain.handle('settings:set', (_e, patch: Partial<AppSettings>) => {
    const s = setSettings(patch);
    if ('theme' in patch) applyTheme();
    // the markdownlint warnings of the files are part of the workspace: read again with the new setting
    // the language of the app is the default language of the document
    if ('lint' in patch || 'linkCheck' in patch || 'lintRules' in patch || 'language' in patch || 'lintMarkerStyle' in patch) {
      for (const id of openIds()) void reloadWorkspace(id).then((ws) => win().webContents.send('workspace', ws)).catch(() => {});
    }
    return s;
  });
  ipcMain.handle('recent:remove', (_e, path: string) => removeRecent(path));

  ipcMain.handle('open:dialog', async (_e, kind: 'file' | 'folder', from?: number) => {
    const lang = uiLanguage();
    const current = from !== undefined && openIds().includes(from) ? projectOf(from) : null;
    const r = await dialog.showOpenDialog(win(), kind === 'file'
      ? { title: t(lang, 'openFileTitle'), defaultPath: current?.root, filters: [{ name: t(lang, 'documentFilter'), extensions: ['md', 'txt'] }], properties: ['openFile'] }
      : { title: t(lang, 'openFolderTitle'), defaultPath: current?.root, properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    return open(r.filePaths[0]);
  });
  ipcMain.handle('open:path', (_e, path: string, asProject?: boolean) => open(path, asProject));
  // "New file" / "New project" of the start page: a .md file with its title, or a folder with a README.md, then opened
  ipcMain.handle('create:new', async (_e, kind: 'file' | 'project') => {
    const lang = uiLanguage();
    const docs = app.getPath('documents');
    const testSave = process.env.BINDMD_USER_DATA && process.env.BINDMD_TEST_SAVE;
    let path = testSave || null;
    if (!path) {
      const r = await dialog.showSaveDialog(win(), kind === 'file'
        ? { title: t(lang, 'newFileTitle'), defaultPath: join(docs, `${t(lang, 'newDocName')}.md`), buttonLabel: t(lang, 'create'),
          filters: [{ name: t(lang, 'documentFilter'), extensions: ['md', 'txt'] }] }
        : { title: t(lang, 'newProjectTitle'), defaultPath: join(docs, t(lang, 'newProjectName')), buttonLabel: t(lang, 'create'),
          filters: [{ name: t(lang, 'folderFilter'), extensions: ['*'] }] });
      if (r.canceled || !r.filePath) return null;
      path = r.filePath;
    }
    const title = (name: string) => `# ${name}
`;
    if (kind === 'file') {
      if (!/\.(md|txt)$/i.test(path)) path += '.md';
      // an existing file is opened as it is, never overwritten
      try { await writeFile(path, title(basename(path, extname(path))), { flag: 'wx' }); } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
      }
      return open(path);
    }
    try { await mkdir(path); } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'EEXIST') throw new Error(t(lang, 'newProjectExists', basename(path)));
      throw e;
    }
    await writeFile(join(path, 'README.md'), title(basename(path)), { flag: 'wx' });
    return open(path, true);
  });
  ipcMain.handle('workspace:reload', (_e, id: number) => localized(reloadWorkspace(id)));
  ipcMain.handle('config:align', async (_e, id: number) => {
    const project = projectOf(id);
    await alignConfig(project.root, project.configLayers);
    return reloadWorkspace(id);
  });
  ipcMain.handle('workspace:close', (_e, id: number) => { closeWorkspace(id); watchWorkspace(id, null); });

  // Files of the workspace
  // Files of the workspaces: keys "<workspace>/<path>" (see fileOf); created and renamed files come back as keys
  const withId = (id: number) => (rel: string) => `${id}/${rel}`;
  ipcMain.handle('file:read', (_e, key: string) => { const f = fileOf(key); return localized(readText(f.root, f.rel)); });
  ipcMain.handle('file:write', (_e, key: string, file: FileText) => { const f = fileOf(key); return localized(writeText(f.root, f.rel, file)); });
  // a copy of the editor's text in another file (file changed by another program: keep both versions)
  ipcMain.handle('file:saveAs', async (e, key: string, name: string, file: FileText) => {
    const f = fileOf(key);
    const folder = dirname(join(f.root, f.rel));
    const testSave = process.env.BINDMD_USER_DATA && process.env.BINDMD_TEST_SAVE;
    let out = testSave || null;
    if (!out) {
      const w = BrowserWindow.fromWebContents(e.sender);
      const opts = { title: t(uiLanguage(), 'saveMineAsTitle'), defaultPath: join(folder, name), properties: ['showOverwriteConfirmation' as const],
        filters: [{ name: 'Markdown', extensions: [extname(name).slice(1) || 'md'] }] };
      const chosen = w ? await dialog.showSaveDialog(w, opts) : await dialog.showSaveDialog(opts);
      if (chosen.canceled || !chosen.filePath) return null;
      out = chosen.filePath;
    }
    await localized(writeText(dirname(out), basename(out), file));
    return out;
  });
  ipcMain.handle('project:conflicts', async (_e, id: number) => {
    const project = projectOf(id);
    const out: { file: string; count: number }[] = [];
    for (const rel of project.files) {
      const text = await readText(project.root, rel).then((r) => r.text, () => '');
      const count = countConflictMarkers(text);
      if (count) out.push({ file: rel, count });
    }
    return out;
  });
  ipcMain.handle('file:create', (_e, dirKey: string, name: string, kind: 'file' | 'folder') => {
    const f = fileOf(dirKey);
    return localized(create(f.root, f.rel, name, kind)).then(withId(f.id));
  });
  ipcMain.handle('file:rename', (_e, key: string, name: string) => { const f = fileOf(key); return localized(renameEntry(f.root, f.rel, name)).then(withId(f.id)); });
  ipcMain.handle('file:trash', (_e, key: string) => { const f = fileOf(key); return localized(trash(f.root, f.rel)); });
  ipcMain.handle('tree:menu', (_e, key: string, kind: TreeNode['kind'] | 'root' | 'single', at?: { x: number; y: number }) => treeMenu(win(), key, kind, at));
  ipcMain.handle('tab:menu', (_e, count: number, single: boolean) => tabMenu(win(), count, single));
  ipcMain.handle('format', (_e, key: string, text: string) => {
    const project = fileOf(key).project;
    // the marker comments take the form chosen (project, else app settings)
    const style = getSettings().lintMarkerStyle;
    const lint = project.config.lint;
    const custom = { start: lint.start, stop: lint.stop };
    return formatMarkdown(text, {
      rules: lint.rules, fileRules: readMarkdownlintFile(project.root), appRules: getSettings().lintRules, markers: custom,
      writeMarkers: writeMarkers((lint.markers || style) as MarkerStyle, custom),
    });
  });
  // warnings of the open file, from its current text (markdownlint if enabled, links)
  ipcMain.handle('lint', (_e, key: string, text: string) => {
    const { project, rel } = fileOf(key);
    const s = getSettings();
    return checkFile(project, rel, text, { markdownlint: s.lint, links: s.linkCheck, appRules: s.lintRules }).map((w) => ({ ...w }));
  });
  ipcMain.handle('lint:defaults', () => defaultLintRules());
  // "Image" dialog: choose an image file (from the folder of the document), copy it next to the document
  ipcMain.handle('image:pick', async (_e, key: string) => {
    const { project, rel } = fileOf(key);
    const lang = uiLanguage();
    const r = await dialog.showOpenDialog(win(), {
      title: t(lang, 'imgPickTitle'), defaultPath: join(project.root, dirname(rel)),
      filters: [{ name: t(lang, 'imgFilter'), extensions: ['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp'] }], properties: ['openFile'],
    });
    if (r.canceled || !r.filePaths[0]) return null;
    return imagePick(project.root, rel, r.filePaths[0]);
  });
  ipcMain.handle('image:copy', async (_e, key: string, abs: string) => {
    const { project, rel } = fileOf(key);
    const dir = join(project.root, dirname(rel));
    const ext = extname(abs);
    const stem = basename(abs, ext);
    // never over an existing file: name-1.png, name-2.png, ...
    for (let i = 0; ; i++) {
      const dest = join(dir, i ? `${stem}-${i}${ext}` : `${stem}${ext}`);
      try {
        await copyFile(abs, dest, fsConstants.COPYFILE_EXCL);
        return imagePick(project.root, rel, dest);
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EEXIST' || i > 999) throw e;
      }
    }
  });
  ipcMain.handle('preview', async (_e, key: string, text: string) => {
    const { id, project, rel } = fileOf(key);
    const r = await renderPreview(project, rel, text, resolveResources(), { imageBase: `bmd://workspace/${id}` });
    return { html: r.html, warnings: r.warnings.map((w) => ({ ...w })) };
  });
  ipcMain.handle('shell:external', async (_e, url: string) => {
    if (/^(https?:|mailto:)/i.test(url)) await shell.openExternal(url);
  });
  // Windows settings page where the user makes BindMD the default app (programs cannot do it themselves)
  ipcMain.handle('shell:default-apps', async () => {
    await shell.openExternal(app.isPackaged ? 'ms-settings:defaultapps?registeredAppUser=BindMD' : 'ms-settings:defaultapps');
  });
  ipcMain.on('dirty', (_e, value: boolean) => { dirty = value; });
  ipcMain.on('window:close', () => {
    closing = true;
    getWindow()?.close();
  });
  ipcMain.handle('export', (_e, id: number, values?: PrintSettings) => exportFromInterface(win(), id, values));

  // Print panel: save the settings into the configuration, print preview of the settings shown
  ipcMain.handle('print:save', async (_e, id: number, values: PrintSettings, create?: ConfigTarget): Promise<SaveSettingsOutcome> => {
    try {
      const project = projectOf(id);
      // the comments are in the language of the document (the one being saved), not of the interface
      const lang = docLanguage(values.lang.trim() || project.defaultLang);
      const block = project.singleFile || create?.kind === 'block' || (project.configLayers[0]?.level ?? 'yaml') !== 'yaml';
      const all = getSettings().printSaveAll;
      values = structuredClone(values);
      if (all) {
        // every setting: also those that follow the app (language, markers), as they are on this computer
        if (!values.lang.trim()) values.lang = project.defaultLang;
        if (!values.lint.markers) values.lint.markers = getSettings().lintMarkerStyle;
      } else {
        // only what differs from the app: the values equal to those of the app go back to "as the app"
        if (values.lang.trim() === project.defaultLang) values.lang = '';
        if (values.lint.markers === getSettings().lintMarkerStyle) values.lint.markers = '';
      }
      const files = await saveConfig(project, values as unknown as Record<string, unknown>, {
        create, comments: configComments(lang), intro: configIntro(lang, block), all, translate: commentsFrom(lang),
      });
      const ws = await reloadWorkspace(id);
      return { status: 'saved', ws, files: files.map((f) => relative(project.root, f).split(sep).join('/')) };
    } catch (e) {
      if (e instanceof ConfigTargetNeeded) return { status: 'needsTarget' };
      return { status: 'error', message: (e as Error).message };
    }
  });
  // "Fix all" of the warnings panel: files on disk are written, open files with unsaved changes get their new text back
  ipcMain.handle('lint:fixAll', async (_e, id: number, files: string[], kinds: string[], texts: Record<string, string>): Promise<FixAllOutcome> => {
    const project = projectOf(id);
    const root = project.root;
    const s = getSettings();
    const chosen = new Set(kinds);
    const out: Record<string, string> = {};
    let fixed = 0;
    let changed = 0;
    try {
      for (const rel of files) {
        const open = texts[rel];
        const file = open === undefined ? await readText(root, rel) : null;
        const r = fixFile(project, rel, open ?? file!.text, chosen, { markdownlint: s.lint, appRules: s.lintRules });
        if (!r.fixed) continue;
        fixed += r.fixed;
        changed++;
        if (open !== undefined) out[rel] = r.text;
        else await writeText(root, rel, { ...file!, text: r.text });
      }
      const ws = await reloadWorkspace(id);
      return { status: 'done', ws, fixed, files: changed, texts: out };
    } catch (e) {
      return { status: 'error', message: (e as Error).message };
    }
  });
  ipcMain.handle('print:move', async (_e, id: number, to: 'yaml' | 'block'): Promise<SaveSettingsOutcome> => {
    try {
      const project = projectOf(id);
      const lang = docLanguage(project.lang);
      const files = await moveConfig(project, to, { intro: { yaml: configIntro(lang, false), block: configIntro(lang, true) } });
      const ws = await reloadWorkspace(id);
      return { status: 'saved', ws, files: files.map((f) => relative(project.root, f).split(sep).join('/')) };
    } catch (e) {
      return { status: 'error', message: (e as Error).message };
    }
  });
  ipcMain.handle('print:preview', async (_e, id: number, values: PrintSettings): Promise<PrintPreviewOutcome> => {
    const lang = uiLanguage();
    if (exporting) return { status: 'error', message: t(lang, 'exportRunning') };
    exporting = true;
    try {
      const opened = projectOf(id);
      const project = await withSettings(opened, values as unknown as Record<string, unknown>);
      if (!project.files.length) return { status: 'error', message: t(lang, 'noFiles') };
      const blocked = await blockedMessage(project);
      if (blocked) return { status: 'error', code: 'blocked', message: blocked };
      const t0 = Date.now();
      const w = win();
      const result = await exportPdf(project, new ElectronPrinter(), resolveResources(), {
        onProgress: (message, stage) => { if (!w.isDestroyed()) w.webContents.send('export-progress', stage, message); },
      });
      lastPreview = { pdf: result.pdf, folder: pdfFolder(project), name: defaultPdfName(project) };
      return {
        status: 'ready', pdf: result.pdf, pages: result.pages, seconds: (Date.now() - t0) / 1000,
        warnings: result.warnings.map((x) => ({ ...x })), name: lastPreview.name,
      };
    } catch (e) {
      if (e instanceof ExportBlocked) return { status: 'error', code: 'blocked', message: blockedText(e.problems) };
      const message = (e as Error).message ?? String(e);
      return { status: 'error', message, code: /pandoc/i.test(message) ? 'pandoc' : undefined };
    } finally {
      exporting = false;
    }
  });
  // "Save PDF…" of the print preview: the PDF already made, no second export
  ipcMain.handle('print:savePreview', async (): Promise<ExportOutcome> => {
    const lang = uiLanguage();
    if (!lastPreview) return { status: 'error', message: t(lang, 'noWorkspace') };
    const out = await askPdfPath(win(), lastPreview.folder, lastPreview.name);
    if (!out) return { status: 'canceled' };
    try {
      await writeFile(out, lastPreview.pdf);
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (code === 'EBUSY' || code === 'EPERM' || code === 'EACCES') return { status: 'error', code: 'busy', message: t(lang, 'fileBusy', basename(out)) };
      return { status: 'error', message: (e as Error).message };
    }
    if (getSettings().openPdfAfterExport) void shell.openPath(out);
    return { status: 'saved', path: out, pages: 0, seconds: 0, warnings: [] };
  });
  // "PDF folder" of the print panel: relative to the root when inside it
  ipcMain.handle('print:pickFolder', async (_e, id: number, current: string) => {
    const project = projectOf(id);
    const start = join(project.root, current || '.');
    const r = await dialog.showOpenDialog(win(), {
      title: t(uiLanguage(), 'ppOutputDirPick'), defaultPath: start, properties: ['openDirectory', 'createDirectory'],
    });
    if (r.canceled || !r.filePaths[0]) return null;
    const rel = relative(project.root, r.filePaths[0]);
    if (!rel) return '';
    return rel.startsWith('..') || isAbsolute(rel) ? r.filePaths[0] : rel.split(sep).join('/');
  });
  // "Use the settings of another project": read only, never written; the panel shows them, saving is up to the user
  ipcMain.handle('print:settingsFrom', async (_e, id: number): Promise<{ values: PrintSettings; from: string; path: string } | null> => {
    const project = projectOf(id);
    let path = (process.env.BINDMD_USER_DATA && process.env.BINDMD_TEST_OPEN) || '';
    if (!path) {
      const r = await dialog.showOpenDialog(win(), {
        title: t(uiLanguage(), 'ppFromOtherTitle'), defaultPath: dirname(project.root), properties: ['openFile'],
        filters: [{ name: t(uiLanguage(), 'ppFromOtherFilter'), extensions: ['yaml', 'yml', 'md', 'txt'] }],
      });
      if (r.canceled || !r.filePaths[0]) return null;
      path = r.filePaths[0];
    }
    const config = await localized(settingsFrom(path, project.root));
    return { values: config as unknown as PrintSettings, from: relative(project.root, path).split(sep).join('/'), path };
  });
  ipcMain.handle('print:closePreview', () => { lastPreview = null; });
  ipcMain.handle('shell:reveal', (_e, path: string) => shell.showItemInFolder(path));
  ipcMain.handle('shell:open', async (_e, path: string) => { await shell.openPath(path); });

  nativeTheme.on('updated', () => getWindow()?.webContents.send('system-theme', nativeTheme.shouldUseDarkColors));
}


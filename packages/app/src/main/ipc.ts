// Handlers for the calls of the interface (window.bindmd, see src/preload).
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, nativeTheme, shell, type MenuItemConstructorOptions } from 'electron';
import { constants as fsConstants } from 'node:fs';
import { copyFile, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, join, relative, sep } from 'node:path';
import { alignConfig, checkFile, defaultLintRules, defaultPdfName, exportPdf, formatMarkdown, readMarkdownlintFile, renderPreview } from '@bindmd/core';
import type {
  AppSettings, ExportOutcome, FileText, ImagePick, Language, SystemInfo, TreeAction, WorkspaceInfo,
} from '../shared/types.js';
import { create, FileError, readText, renameEntry, trash, Watcher, writeText } from './files.js';
import { ElectronPrinter } from './printer.js';
import { resolveResources } from './resources.js';
import { addRecent, getSettings, removeRecent, setSettings } from './settings.js';
import { closeWorkspace, currentProject, openWorkspace, reloadWorkspace, WorkspaceError } from './workspace.js';
import { t } from '../shared/i18n.js';

export function systemLanguage(): Language {
  const langs = app.getPreferredSystemLanguages?.() ?? [app.getLocale()];
  for (const l of langs) {
    const code = l.slice(0, 2).toLowerCase();
    if (code === 'it' || code === 'en') return code;
  }
  return 'en';
}

export function uiLanguage(): Language {
  const s = getSettings().language;
  return s === 'system' ? systemLanguage() : s;
}

export function applyTheme() {
  nativeTheme.themeSource = getSettings().theme;
}

/** Opens a workspace and records it among the recent ones. */
let watcher: Watcher | null = null;
let windowRef: () => BrowserWindow | null = () => null;

/** Watches the folder of the workspace and tells the interface what changed. */
function watchWorkspace(root: string | null) {
  watcher?.close();
  watcher = root ? new Watcher(root, (paths) => windowRef()?.webContents.send('files-changed', paths)) : null;
}

/** Errors with a code become messages in the interface language. */
function localized<T>(p: Promise<T>): Promise<T> {
  return p.catch((e) => {
    if (e instanceof WorkspaceError || e instanceof FileError) throw new Error(t(uiLanguage(), e.code));
    throw e;
  });
}

const root = () => {
  const p = currentProject();
  if (!p) throw new Error(t(uiLanguage(), 'noWorkspace'));
  return p.root;
};

export async function open(path: string, asProject?: boolean): Promise<WorkspaceInfo> {
  const ws = await localized(openWorkspace(path, asProject));
  watchWorkspace(ws.root);
  addRecent({ path: ws.target, kind: ws.target === ws.root ? 'folder' : 'file', title: ws.title });
  return ws;
}

let exporting = false;

async function exportFromInterface(win: BrowserWindow): Promise<ExportOutcome> {
  const lang = uiLanguage();
  if (exporting) return { status: 'error', message: t(lang, 'exportRunning') };
  const opened = currentProject();
  if (!opened) return { status: 'error', message: t(lang, 'noWorkspace') };
  exporting = true;
  try {
    // Read the project again: configuration and files may have changed since it was opened
    const ws = await reloadWorkspace();
    const project = currentProject()!;
    if (ws) win.webContents.send('workspace', ws);
    if (!project.files.length) return { status: 'error', message: t(lang, 'noFiles') };

    // Automated interface tests (scripts/ui-shot.mjs, separate profile) cannot click the system dialog
    const testSave = process.env.BINDMD_USER_DATA && process.env.BINDMD_TEST_SAVE;
    const chosen = testSave ? { canceled: false, filePath: testSave } : await dialog.showSaveDialog(win, {
      title: t(lang, 'savePdfTitle'),
      defaultPath: join(project.root, defaultPdfName(project)),
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
      properties: ['showOverwriteConfirmation'],
    });
    if (chosen.canceled || !chosen.filePath) return { status: 'canceled' };
    const out = /\.pdf$/i.test(chosen.filePath) ? chosen.filePath : `${chosen.filePath}.pdf`;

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
    const message = (e as Error).message ?? String(e);
    return { status: 'error', message, code: /pandoc/i.test(message) ? 'pandoc' : undefined };
  } finally {
    exporting = false;
  }
}

async function treeMenu(win: BrowserWindow, rel: string, kind: 'dir' | 'md' | 'yaml' | 'image' | 'root'): Promise<TreeAction | null> {
  const lang = uiLanguage();
  const action = await new Promise<TreeAction | null>((done) => {
    let chosen: TreeAction | null = null;
    const item = (label: Parameters<typeof t>[1], a: TreeAction): MenuItemConstructorOptions =>
      ({ label: t(lang, label), click: () => { chosen = a; } });
    const items: MenuItemConstructorOptions[] = [item('menuNewFile', 'newFile'), item('menuNewFolder', 'newFolder')];
    if (kind !== 'root') items.push({ type: 'separator' }, item('menuRename', 'rename'), item('menuDelete', 'delete'));
    items.push({ type: 'separator' }, item('menuReveal', 'reveal'));
    Menu.buildFromTemplate(items).popup({ window: win, callback: () => setTimeout(() => done(chosen), 0) });
  });
  if (action === 'reveal') {
    shell.showItemInFolder(join(root(), rel));
    return null;
  }
  // the interface asks for the confirmation of a delete (its dialog follows the theme)
  return action;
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
    if (('lint' in patch || 'lintRules' in patch) && currentProject()) {
      void reloadWorkspace().then((ws) => { if (ws) win().webContents.send('workspace', ws); }).catch(() => {});
    }
    return s;
  });
  ipcMain.handle('recent:remove', (_e, path: string) => removeRecent(path));

  ipcMain.handle('open:dialog', async (_e, kind: 'file' | 'folder') => {
    const lang = uiLanguage();
    const current = currentProject();
    const r = await dialog.showOpenDialog(win(), kind === 'file'
      ? { title: t(lang, 'openFileTitle'), defaultPath: current?.root, filters: [{ name: t(lang, 'documentFilter'), extensions: ['md', 'txt'] }], properties: ['openFile'] }
      : { title: t(lang, 'openFolderTitle'), defaultPath: current?.root, properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    return open(r.filePaths[0]);
  });
  ipcMain.handle('open:path', (_e, path: string, asProject?: boolean) => open(path, asProject));
  ipcMain.handle('workspace:reload', () => reloadWorkspace());
  ipcMain.handle('config:align', async () => {
    const project = currentProject();
    if (!project) throw new Error(t(uiLanguage(), 'noWorkspace'));
    await alignConfig(project.root, project.configLayers);
    return reloadWorkspace();
  });
  ipcMain.handle('workspace:close', () => { closeWorkspace(); watchWorkspace(null); });

  // Files of the workspace
  ipcMain.handle('file:read', (_e, rel: string) => localized(readText(root(), rel)));
  ipcMain.handle('file:write', (_e, rel: string, file: FileText) => localized(writeText(root(), rel, file)));
  ipcMain.handle('file:create', (_e, dirRel: string, name: string, kind: 'file' | 'folder') => localized(create(root(), dirRel, name, kind)));
  ipcMain.handle('file:rename', (_e, rel: string, name: string) => localized(renameEntry(root(), rel, name)));
  ipcMain.handle('file:trash', (_e, rel: string) => localized(trash(root(), rel)));
  ipcMain.handle('tree:menu', (_e, rel: string, kind: 'dir' | 'md' | 'yaml' | 'image' | 'root') => treeMenu(win(), rel, kind));
  ipcMain.handle('format', (_e, _rel: string, text: string) => {
    const project = currentProject();
    if (!project) return formatMarkdown(text, { appRules: getSettings().lintRules });
    const lint = project.config.lint;
    return formatMarkdown(text, {
      rules: lint.rules, fileRules: readMarkdownlintFile(project.root), appRules: getSettings().lintRules, markers: { start: lint.start, stop: lint.stop },
    });
  });
  // warnings of the open file, from its current text (markdownlint if enabled, links)
  ipcMain.handle('lint', (_e, rel: string, text: string) => {
    const project = currentProject();
    if (!project) return [];
    const s = getSettings();
    return checkFile(project, rel, text, { markdownlint: s.lint, appRules: s.lintRules }).map((w) => ({ ...w }));
  });
  ipcMain.handle('lint:defaults', () => defaultLintRules());
  // "Image" dialog: choose an image file (from the folder of the document), copy it next to the document
  ipcMain.handle('image:pick', async (_e, rel: string) => {
    const project = currentProject();
    if (!project) return null;
    const lang = uiLanguage();
    const r = await dialog.showOpenDialog(win(), {
      title: t(lang, 'imgPickTitle'), defaultPath: join(project.root, dirname(rel)),
      filters: [{ name: t(lang, 'imgFilter'), extensions: ['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp'] }], properties: ['openFile'],
    });
    if (r.canceled || !r.filePaths[0]) return null;
    return imagePick(project.root, rel, r.filePaths[0]);
  });
  ipcMain.handle('image:copy', async (_e, rel: string, abs: string) => {
    const project = currentProject();
    if (!project) throw new Error(t(uiLanguage(), 'noWorkspace'));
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
  ipcMain.handle('preview', async (_e, rel: string, text: string) => {
    const project = currentProject();
    if (!project) throw new Error(t(uiLanguage(), 'noWorkspace'));
    const r = await renderPreview(project, rel, text, resolveResources(), { imageBase: 'bmd://workspace' });
    return { html: r.html, warnings: r.warnings.map((w) => ({ ...w })) };
  });
  ipcMain.handle('shell:external', async (_e, url: string) => {
    if (/^(https?:|mailto:)/i.test(url)) await shell.openExternal(url);
  });
  ipcMain.on('dirty', (_e, value: boolean) => { dirty = value; });
  ipcMain.on('window:close', () => {
    closing = true;
    getWindow()?.close();
  });
  ipcMain.handle('export', () => exportFromInterface(win()));
  ipcMain.handle('shell:reveal', (_e, path: string) => shell.showItemInFolder(path));
  ipcMain.handle('shell:open', async (_e, path: string) => { await shell.openPath(path); });

  nativeTheme.on('updated', () => getWindow()?.webContents.send('system-theme', nativeTheme.shouldUseDarkColors));
}


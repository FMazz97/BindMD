// Handlers for the calls of the interface (window.bindmd, see src/preload).
import { app, BrowserWindow, dialog, ipcMain, nativeTheme, shell } from 'electron';
import { writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { defaultPdfName, exportPdf } from '@bindmd/core';
import type { AppSettings, ExportOutcome, Language, SystemInfo, WorkspaceInfo } from '../shared/types.js';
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
export async function open(path: string, asProject?: boolean): Promise<WorkspaceInfo> {
  let ws: WorkspaceInfo;
  try {
    ws = await openWorkspace(path, asProject);
  } catch (e) {
    throw e instanceof WorkspaceError ? new Error(t(uiLanguage(), e.code)) : e;
  }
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

export function registerIpc(getWindow: () => BrowserWindow | null) {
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
    return s;
  });
  ipcMain.handle('recent:remove', (_e, path: string) => removeRecent(path));

  ipcMain.handle('open:dialog', async (_e, kind: 'file' | 'folder') => {
    const lang = uiLanguage();
    const current = currentProject();
    const r = await dialog.showOpenDialog(win(), kind === 'file'
      ? { title: t(lang, 'openFileTitle'), defaultPath: current?.root, filters: [{ name: 'Markdown', extensions: ['md'] }], properties: ['openFile'] }
      : { title: t(lang, 'openFolderTitle'), defaultPath: current?.root, properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    return open(r.filePaths[0]);
  });
  ipcMain.handle('open:path', (_e, path: string, asProject?: boolean) => open(path, asProject));
  ipcMain.handle('workspace:reload', () => reloadWorkspace());
  ipcMain.handle('workspace:close', () => closeWorkspace());
  ipcMain.handle('export', () => exportFromInterface(win()));
  ipcMain.handle('shell:reveal', (_e, path: string) => shell.showItemInFolder(path));
  ipcMain.handle('shell:open', async (_e, path: string) => { await shell.openPath(path); });

  nativeTheme.on('updated', () => getWindow()?.webContents.send('system-theme', nativeTheme.shouldUseDarkColors));
}


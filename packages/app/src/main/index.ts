import { app, BrowserWindow, ipcMain, Menu, screen, shell, type MenuItemConstructorOptions } from 'electron';
import { computeGeometry, DEFAULTS } from '@bindmd/core';
import { readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs, runExport } from './cli.js';
import { applyTheme, guardClose, open, registerIpc, uiLanguage } from './ipc.js';
import { t } from '../shared/i18n.js';
import { handleProtocol, registerSchemes } from './protocol.js';
import { startUpdater } from './updater.js';
import type { StartupInfo } from '../shared/types.js';

// Same id as the installer's shortcuts (appId in electron-builder.yml): the taskbar groups the windows under them
app.setAppUserModelId('io.github.fmazz97.bindmd');

// Separate profile for automated interface tests (scripts/ui-shot.mjs)
if (process.env.BINDMD_USER_DATA) app.setPath('userData', process.env.BINDMD_USER_DATA);

/** Arguments after the executable; in development also after the app path, which may follow Chromium switches */
function argsOf(commandLine: string[]): string[] {
  const rest = commandLine.slice(1);
  if (app.isPackaged) return rest;
  const appPath = rest.findIndex((a) => !a.startsWith('-'));
  return appPath < 0 ? [] : rest.slice(appPath + 1);
}
const args = parseArgs(argsOf(process.argv));

if (args.export) {
  // Its own folder for the browser data (cache, storage): the profile may be in use by an open BindMD window, and
  // Chromium would print errors about the locked cache; the settings stay in the usual profile
  const session = join(tmpdir(), `BindMD-export-${process.pid}`);
  app.setPath('sessionData', session);
  app.commandLine.appendSwitch('disable-gpu-shader-disk-cache');
  // folders of earlier exports (still locked while they run: those stay)
  for (const name of readdirSync(tmpdir())) {
    if (/^BindMD-export-\d+$/.test(name) && name !== `BindMD-export-${process.pid}`) {
      try { rmSync(join(tmpdir(), name), { recursive: true, force: true }); } catch { /* in use */ }
    }
  }
  // Headless export: no window, no single-instance lock
  app.whenReady().then(async () => {
    const code = await runExport(args);
    app.exit(code);
  });
  app.on('window-all-closed', () => { /* keep running until the export ends */ });
} else {
  startInterface();
}

function startInterface() {
  if (!app.requestSingleInstanceLock()) {
    // Another window is open: it receives our arguments through 'second-instance'
    app.quit();
    return;
  }
  let main: BrowserWindow | null = null;

  // Workspace given on the command line, collected by the interface when it starts
  let startup: Promise<StartupInfo> = Promise.resolve({ ws: null });
  if (args.open_target) {
    const target = resolve(args.open_target);
    startup = app.whenReady()
      .then(() => open(target, args.asProject || undefined))
      .then((ws) => ({ ws }))
      .catch((e) => ({ ws: null, error: { path: target, message: (e as Error).message } }));
  }
  ipcMain.handle('startup', () => startup);

  /**
   * First size of the window: room for the tree, the editor and the preview at 100% side by side (default page,
   * A4 with the default margins; the preview needs the text width plus its margins), within the screen; on a
   * smaller screen the window opens maximized and the preview fits itself (down to 50%).
   */
  const initialSize = async (): Promise<{ width: number; height: number; maximize: boolean }> => {
    const area = screen.getPrimaryDisplay().workAreaSize;
    let pageWidth = 643;
    try { pageWidth = Math.round(((await computeGeometry(DEFAULTS, app.getPath('userData'), [])).contentWidthMm * 96) / 25.4); } catch { /* default */ }
    // tree 280 + splitters, then editor and preview with the same width: the page, its margins (64), the scroll bar and the window frame
    const pane = pageWidth + 64 + 40;
    const want = 280 + 4 + 4 + 2 * pane;
    const height = Math.min(area.height, Math.max(900, Math.round(area.height * 0.9)));
    return { width: Math.min(want, area.width), height, maximize: want > area.width };
  };

  const createWindow = async () => {
    const size = await initialSize();
    main = new BrowserWindow({
      width: size.width,
      height: size.height,
      minWidth: 720,
      minHeight: 480,
      show: false,
      title: 'BindMD',
      backgroundColor: '#ffffff',
      webPreferences: {
        preload: join(import.meta.dirname, '../preload/index.cjs'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    main.once('ready-to-show', () => { if (size.maximize) main?.maximize(); main?.show(); });
    // Links never replace the interface: web addresses open in the browser
    main.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
      return { action: 'deny' };
    });
    main.webContents.on('will-navigate', (e) => e.preventDefault());
    // No menu bar: the interface has its own toolbar. F12 / Ctrl+Shift+I open the developer tools.
    main.webContents.on('before-input-event', (_e, input) => {
      if (input.type === 'keyDown' && (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i'))) {
        main?.webContents.toggleDevTools();
      }
    });
    // Right-click menu of the editor and of selected text (the tree has its own menu)
    main.webContents.on('context-menu', (_e, params) => {
      const lang = uiLanguage();
      const f = params.editFlags;
      const items: MenuItemConstructorOptions[] = params.isEditable
        ? [
            { role: 'cut', label: t(lang, 'cut'), accelerator: 'CmdOrCtrl+X', enabled: f.canCut },
            { role: 'copy', label: t(lang, 'copy'), accelerator: 'CmdOrCtrl+C', enabled: f.canCopy },
            { role: 'paste', label: t(lang, 'paste'), accelerator: 'CmdOrCtrl+V', enabled: f.canPaste },
          ]
        : params.selectionText.trim()
          ? [{ role: 'copy', label: t(lang, 'copy'), accelerator: 'CmdOrCtrl+C' }]
          : [];
      if (items.length && main) Menu.buildFromTemplate(items).popup({ window: main });
    });
    guardClose(main);
    main.on('closed', () => { main = null; });
    if (process.env.ELECTRON_RENDERER_URL) void main.loadURL(process.env.ELECTRON_RENDERER_URL);
    else void main.loadFile(join(import.meta.dirname, '../renderer/index.html'));
  };

  app.on('second-instance', (_e, commandLine, workingDirectory) => {
    if (!main) return;
    if (main.isMinimized()) main.restore();
    main.focus();
    const a = parseArgs(argsOf(commandLine));
    if (!a.open_target) return;
    // The interface opens it, after handling unsaved changes
    main.webContents.send('open-request', resolve(workingDirectory, a.open_target), a.asProject || undefined);
  });

  Menu.setApplicationMenu(null);
  registerSchemes();
  registerIpc(() => main);
  app.whenReady().then(() => {
    handleProtocol();
    applyTheme();
    void createWindow();
    startUpdater(() => main);
  });
  app.on('window-all-closed', () => app.quit());
}

// Updates from GitHub Releases (electron-updater reads latest.yml of the newest published release): checked at
// startup (setting "Check for updates automatically"), downloaded in the background, installed when the user restarts or closes BindMD. Only in the installed app.
import { app, dialog, type BrowserWindow } from 'electron';
import electronUpdater from 'electron-updater';
import { t } from '../shared/i18n.js';
import { uiLanguage } from './language.js';
import { getSettings } from './settings.js';

export function startUpdater(getWindow: () => BrowserWindow | null) {
  if (!app.isPackaged || process.env.BINDMD_NO_UPDATE || !getSettings().autoUpdate) return;
  const { autoUpdater } = electronUpdater;
  // no log of its own on the console (it would show up in the terminal of `bindmd`): only short messages below
  autoUpdater.logger = null;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  // "Restart now": the window closes as usual (with the question about unsaved changes, which can cancel it);
  // once BindMD quits the installer shows only its progress bar (no questions: --updated skips the pages, see
  // installer.nsh) and starts BindMD again without stopping at the last page.
  // "Later": the installer runs silently when BindMD is closed (autoInstallOnAppQuit), without starting it.
  let restart = false;
  app.on('will-quit', () => { if (restart) autoUpdater.quitAndInstall(false, true); });
  autoUpdater.on('update-downloaded', async (info) => {
    const lang = uiLanguage();
    const win = getWindow();
    const opts = {
      type: 'info' as const,
      message: t(lang, 'updateReady', info.version),
      detail: t(lang, 'updateReadyDetail'),
      buttons: [t(lang, 'updateRestart'), t(lang, 'updateLater')],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
    };
    const { response } = win ? await dialog.showMessageBox(win, opts) : await dialog.showMessageBox(opts);
    if (response !== 0) return;
    restart = true;
    const w = getWindow();
    if (w) w.close();
    else app.quit();
  });
  // no release published yet, no network, GitHub not reachable: nothing to say, the next start tries again
  autoUpdater.on('error', () => {});
  autoUpdater.checkForUpdates().catch(() => {});
}

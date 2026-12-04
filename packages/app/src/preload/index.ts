// Bridge between the interface and the main process: window.bindmd (types in src/shared/types.ts).
import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron';
import type { BindmdApi } from '../shared/types.js';

function listen<A extends unknown[]>(channel: string, cb: (...args: A) => void): () => void {
  const handler = (_e: IpcRendererEvent, ...args: unknown[]) => cb(...(args as A));
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

const api: BindmdApi = {
  system: () => ipcRenderer.invoke('system'),
  startup: () => ipcRenderer.invoke('startup'),
  pathForFile: (file) => webUtils.getPathForFile(file),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  openDialog: (kind) => ipcRenderer.invoke('open:dialog', kind),
  openPath: (path, asProject) => ipcRenderer.invoke('open:path', path, asProject),
  reload: () => ipcRenderer.invoke('workspace:reload'),
  close: () => ipcRenderer.invoke('workspace:close'),
  exportPdf: () => ipcRenderer.invoke('export'),
  revealFile: (path) => ipcRenderer.invoke('shell:reveal', path),
  openFile: (path) => ipcRenderer.invoke('shell:open', path),
  removeRecent: (path) => ipcRenderer.invoke('recent:remove', path),
  onWorkspace: (cb) => listen('workspace', cb),
  onOpenError: (cb) => listen('open-error', cb),
  onExportProgress: (cb) => listen('export-progress', cb),
  onSystemTheme: (cb) => listen('system-theme', cb),
};

contextBridge.exposeInMainWorld('bindmd', api);

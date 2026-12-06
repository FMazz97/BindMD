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
  exportPdf: (values) => ipcRenderer.invoke('export', values),
  saveSettings: (values, create) => ipcRenderer.invoke('print:save', values, create),
  printPreview: (values) => ipcRenderer.invoke('print:preview', values),
  savePreview: () => ipcRenderer.invoke('print:savePreview'),
  closePreview: () => ipcRenderer.invoke('print:closePreview'),
  pickOutputFolder: (current) => ipcRenderer.invoke('print:pickFolder', current),
  moveConfig: (to) => ipcRenderer.invoke('print:move', to),
  fixAll: (files, kinds, texts) => ipcRenderer.invoke('lint:fixAll', files, kinds, texts),
  revealFile: (path) => ipcRenderer.invoke('shell:reveal', path),
  openFile: (path) => ipcRenderer.invoke('shell:open', path),
  removeRecent: (path) => ipcRenderer.invoke('recent:remove', path),
  alignConfig: () => ipcRenderer.invoke('config:align'),
  formatText: (rel, text) => ipcRenderer.invoke('format', rel, text),
  lintText: (rel, text) => ipcRenderer.invoke('lint', rel, text),
  lintDefaults: () => ipcRenderer.invoke('lint:defaults'),
  pickImage: (rel) => ipcRenderer.invoke('image:pick', rel),
  copyImage: (rel, abs) => ipcRenderer.invoke('image:copy', rel, abs),
  onWorkspace: (cb) => listen('workspace', cb),
  onOpenRequest: (cb) => listen('open-request', cb),
  onExportProgress: (cb) => listen('export-progress', cb),
  onSystemTheme: (cb) => listen('system-theme', cb),
  readFile: (rel) => ipcRenderer.invoke('file:read', rel),
  writeFile: (rel, file) => ipcRenderer.invoke('file:write', rel, file),
  createEntry: (dirRel, name, kind) => ipcRenderer.invoke('file:create', dirRel, name, kind),
  renameEntry: (rel, name) => ipcRenderer.invoke('file:rename', rel, name),
  trashEntry: (rel) => ipcRenderer.invoke('file:trash', rel),
  treeMenu: (rel, kind) => ipcRenderer.invoke('tree:menu', rel, kind),
  tabMenu: (index, count) => ipcRenderer.invoke('tab:menu', index, count),
  preview: (rel, text) => ipcRenderer.invoke('preview', rel, text),
  openExternal: (url) => ipcRenderer.invoke('shell:external', url),
  setDirty: (dirty) => ipcRenderer.send('dirty', dirty),
  closeWindow: () => ipcRenderer.send('window:close'),
  onFilesChanged: (cb) => listen('files-changed', cb),
  onCloseRequest: (cb) => listen('close-request', cb),
};

contextBridge.exposeInMainWorld('bindmd', api);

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
  openDialog: (kind, from) => ipcRenderer.invoke('open:dialog', kind, from),
  openPath: (path, asProject) => ipcRenderer.invoke('open:path', path, asProject),
  createNew: (kind) => ipcRenderer.invoke('create:new', kind),
  reload: (ws) => ipcRenderer.invoke('workspace:reload', ws),
  close: (ws) => ipcRenderer.invoke('workspace:close', ws),
  exportPdf: (ws, values) => ipcRenderer.invoke('export', ws, values),
  saveSettings: (ws, values, create) => ipcRenderer.invoke('print:save', ws, values, create),
  printPreview: (ws, values) => ipcRenderer.invoke('print:preview', ws, values),
  savePreview: () => ipcRenderer.invoke('print:savePreview'),
  closePreview: () => ipcRenderer.invoke('print:closePreview'),
  pickOutputFolder: (ws, current) => ipcRenderer.invoke('print:pickFolder', ws, current),
  settingsFrom: (ws) => ipcRenderer.invoke('print:settingsFrom', ws),
  moveConfig: (ws, to) => ipcRenderer.invoke('print:move', ws, to),
  fixAll: (ws, files, kinds, texts) => ipcRenderer.invoke('lint:fixAll', ws, files, kinds, texts),
  revealFile: (path) => ipcRenderer.invoke('shell:reveal', path),
  openFile: (path) => ipcRenderer.invoke('shell:open', path),
  removeRecent: (path) => ipcRenderer.invoke('recent:remove', path),
  alignConfig: (ws) => ipcRenderer.invoke('config:align', ws),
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
  saveFileAs: (key, name, file) => ipcRenderer.invoke('file:saveAs', key, name, file),
  conflicts: (ws) => ipcRenderer.invoke('project:conflicts', ws),
  createEntry: (dirRel, name, kind) => ipcRenderer.invoke('file:create', dirRel, name, kind),
  renameEntry: (rel, name) => ipcRenderer.invoke('file:rename', rel, name),
  trashEntry: (rel) => ipcRenderer.invoke('file:trash', rel),
  treeMenu: (rel, kind, at) => ipcRenderer.invoke('tree:menu', rel, kind, at),
  tabMenu: (count, single) => ipcRenderer.invoke('tab:menu', count, single),
  preview: (rel, text) => ipcRenderer.invoke('preview', rel, text),
  openExternal: (url) => ipcRenderer.invoke('shell:external', url),
  openDefaultApps: () => ipcRenderer.invoke('shell:default-apps'),
  setDirty: (dirty) => ipcRenderer.send('dirty', dirty),
  closeWindow: () => ipcRenderer.send('window:close'),
  onFilesChanged: (cb) => listen('files-changed', cb),
  onCloseRequest: (cb) => listen('close-request', cb),
};

contextBridge.exposeInMainWorld('bindmd', api);

// Types shared by the main process, the preload script and the interface.
// Kept free of Node and DOM types: both sides compile this file.

export type ThemeSetting = 'system' | 'light' | 'dark';
export type LanguageSetting = 'system' | 'it' | 'en';
export type Language = 'it' | 'en';

export interface RecentItem {
  /** Absolute path of the folder or file */
  path: string;
  kind: 'folder' | 'file';
  title: string;
}

/** Application preferences, saved in the user's profile (never in the project). */
export interface AppSettings {
  language: LanguageSetting;
  theme: ThemeSetting;
  autosave: boolean;
  scrollSync: boolean;
  /** Code colors in the live preview (the PDF follows the project's code.colors) */
  previewCodeColors: boolean;
  lint: boolean;
  /** Warnings about links and images (file left out or missing, missing anchor) */
  linkCheck: boolean;
  /** Folders without documents, YAML or images (shown dimmed) can be opened in the tree */
  treeOpenOtherFolders: boolean;
  /** Files BindMD does not open are listed in the tree (dimmed, not clickable) */
  treeShowOtherFiles: boolean;
  /** markdownlint rules turned on or off by the user, only those that differ from the defaults (the project's
   *  .markdownlint file and lint.rules come first) */
  lintRules: Record<string, boolean>;
  /** Markers that "Turn off" writes when the project does not choose: markdownlint comments or START/STOP_no_lint */
  lintMarkerStyle: 'markdownlint' | 'bindmd';
  /** "Save settings" writes every print setting, defaults included (the PDF is the same on any computer); false = only
   *  the settings that differ from the app (defaults and settings), every other one removed */
  printSaveAll: boolean;
  openPdfAfterExport: boolean;
  autoUpdate: boolean;
  /** Font size of the editor, in pixels */
  editorFontSize: number;
  recent: RecentItem[];
}

/** Font sizes of the editor (settings, Ctrl + wheel, Ctrl + +/-) */
export const FONT_SIZES = [10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24];

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'system',
  theme: 'system',
  autosave: false,
  scrollSync: true,
  previewCodeColors: true,
  lint: false,
  linkCheck: true,
  treeOpenOtherFolders: false,
  treeShowOtherFiles: false,
  lintRules: {},
  lintMarkerStyle: 'markdownlint',
  printSaveAll: true,
  openPdfAfterExport: true,
  autoUpdate: true,
  editorFontSize: 13,
  recent: [],
};

export const MAX_RECENT = 10;

export interface WarningInfo {
  source: string;
  severity: 'error' | 'warning' | 'info';
  /** English text (command line); the interface shows the translation of `code` */
  message: string;
  file?: string;
  line?: number;
  column?: number;
  length?: number;
  /** markdownlint rule */
  rule?: string;
  code?: string;
  args?: (string | number)[];
  /** markdownlint fix: line `line` becomes `text` (null: removed), computed on the line `expect` */
  fix?: { line: number; text: string | null; expect: string };
}

export interface TreeNode {
  name: string;
  /** Path relative to the workspace root, "/" separators */
  path: string;
  /** 'other': a file BindMD does not open (shown dimmed, not clickable) */
  kind: 'dir' | 'md' | 'yaml' | 'image' | 'other';
  children?: TreeNode[];
  /** Folder without documents, YAML or images anywhere inside (shown dimmed) */
  muted?: boolean;
  /** Markdown file included in the PDF */
  included?: boolean;
}

export interface WorkspaceInfo {
  /** Number of the workspace among those open (projects and single files can be open together) */
  id: number;
  /** Path that was opened: folder, or Markdown file */
  target: string;
  root: string;
  singleFile: boolean;
  title: string;
  version: string;
  /** Markdown files included in the PDF, in order */
  files: string[];
  config: { kind: 'yaml' | 'comment' | 'external' | 'none'; path?: string };
  /** Every configuration source, highest first (paths relative to the root) */
  configSources: string[];
  /** The sources hold different values: the interface offers to align them */
  configMisaligned: boolean;
  warnings: WarningInfo[];
  tree: TreeNode[];
  /** The tree was cut because the folder holds too many files */
  treeTruncated: boolean;
  /** Width of the text area of the PDF page, in CSS pixels: the preview column has the same width */
  pageWidthPx: number;
  /** Excluded-zone markers of the configuration (the editor needs them for the synchronized scrolling) */
  excludeZone: { start: string; stop: string };
  /** Markers that "Turn off" writes around the block of a warning, and every pair recognized in the text */
  lintMarkers: { start: string; stop: string; known: { start: string; stop: string }[] };
  /** What the print panel shows and edits */
  print: PrintInfo;
}

/** Print settings: the configuration schema of core (packages/core/src/config/schema.ts), image paths from the root */
export interface PrintSettings {
  title: string;
  subtitle: string;
  author: string;
  authorFromGit: boolean;
  authorFromGitAll: boolean;
  version: string;
  versionFromGit: boolean;
  date: string;
  dateAuto: boolean;
  dateFromTag: boolean;
  showDate: boolean;
  lang: string;
  output: string;
  outputDir: string;
  outputUnderscore: boolean;
  cover: boolean;
  toc: boolean;
  tocTitle: string;
  tocDepth: number;
  files: string[];
  exclude: string[];
  excludeZone: { start: string; stop: string };
  page: { size: string; orientation: 'portrait' | 'landscape'; margins: { top: string; bottom: string; left: string; right: string } };
  header: { left: string; right: string; logo: string };
  footer: {
    pageNumber: 'left' | 'center' | 'right' | 'off';
    pageFormat: string;
    left: string;
    center: string;
    right: string;
    image: string;
    imagePosition: 'left' | 'center' | 'right';
  };
  code: { colors: boolean };
  lint: { rules: Record<string, unknown>; markers: string; start: string; stop: string };
}

export interface PrintInfo {
  /** Settings in use (every key, defaults included) */
  values: PrintSettings;
  /** Defaults of every key */
  defaults: PrintSettings;
  /** Markdown files of the project in the default order, none excluded (page "Files") */
  documents: string[];
  /** Title, version and author when the settings leave them empty (author: of the latest Git tag; authors: every
   *  author up to it) */
  autoTitle: string;
  autoVersion: string;
  autoAuthor: string;
  autoAuthors: string;
  /** Where the automatic title comes from (first heading of a file, file name, folder name) */
  autoTitleSource: { kind: 'heading'; file: string } | { kind: 'file' } | { kind: 'folder' };
  /** Latest Git tag and whether its author is the tagger (annotated tag) or the author of its commit */
  autoTag: { tag: string; tagger: boolean } | null;
  /** Today and the day of the latest Git tag ('' without tags), YYYY-MM-DD: the automatic dates */
  autoToday: string;
  autoTagDate: string;
  /** Where the configuration can be moved ("Move to …"): bindmd.yaml <-> block of the main file; null = cannot */
  moveTo: { kind: 'yaml' } | { kind: 'block'; file: string } | null;
  /** File that gets the <!--bindmd block when the project has no configuration and the user chooses a block */
  blockFile: string | null;
  /** The configuration comes from a file given on the command line: it cannot be saved */
  external: boolean;
  /** bindmd/header.* and bindmd/footer.* exist: used when logo / image are empty */
  autoLogo: boolean;
  autoFooterImage: boolean;
  /** Language of the document when the settings leave it empty (the app's) */
  defaultLang: string;
  /** markdownlint warnings on in the app settings */
  lintEnabled: boolean;
  /** On / off of every rule without lint.rules of the project (.markdownlint file, app settings, defaults) */
  lintInherited: Record<string, boolean>;
  /** The project's .markdownlint file, if any */
  lintFile: string | null;
  /** Markers of the app settings (lint.markers empty) */
  appMarkerStyle: 'markdownlint' | 'bindmd';
}

/** Answer of "Save settings" */
export type SaveSettingsOutcome =
  | { status: 'saved'; ws: WorkspaceInfo; files: string[] }
  | { status: 'needsTarget' }
  | { status: 'error'; message: string };

/** Answer of "Print preview": the PDF made from the settings shown in the panel */
export type PrintPreviewOutcome =
  | { status: 'ready'; pdf: Uint8Array; pages: number; seconds: number; warnings: WarningInfo[]; name: string }
  | { status: 'error'; message: string; code?: 'busy' | 'pandoc' | 'blocked' };

/** A text file as the editor sees it: "
" line endings; the original ones and the BOM are restored on save. */
export interface FileText {
  text: string;
  eol: 'lf' | 'crlf';
  bom: boolean;
}

export interface PreviewResult {
  html: string;
  warnings: WarningInfo[];
}

export type TreeAction = 'newFile' | 'newFolder' | 'rename' | 'delete' | 'reveal' | 'expandAll' | 'collapseAll';
export type TabAction = 'close' | 'closeOthers' | 'closeAll' | 'openSingle';
export type UnsavedChoice = 'save' | 'discard' | 'cancel';

/** URL of the live preview page (served by the main process) */
export const PREVIEW_URL = 'bmd://app/assets/preview.html';

export type ExportStage = 'pandoc' | 'layout' | 'pages' | 'final' | 'overlay';

/** Answer of "Fix all": new texts of the open files with unsaved changes (the others are written on disk) */
export type FixAllOutcome =
  | { status: 'done'; ws: WorkspaceInfo; fixed: number; files: number; texts: Record<string, string> }
  | { status: 'error'; message: string };

export type ExportOutcome =
  | { status: 'saved'; path: string; pages: number; seconds: number; warnings: WarningInfo[] }
  | { status: 'canceled' }
  | { status: 'error'; message: string; code?: 'busy' | 'pandoc' | 'blocked' };

export interface SystemInfo {
  /** Language of the operating system, already reduced to a supported one */
  language: Language;
  /** Dark theme active in the operating system */
  dark: boolean;
  version: string;
  platform: string;
}

/** Workspace given on the command line, collected by the interface when it starts */
export interface StartupInfo {
  ws: WorkspaceInfo | null;
  error?: { path: string; message: string };
}

/** API exposed to the interface as window.bindmd */
/** An image chosen in the "Image" dialog */
export interface ImagePick {
  /** Path from the document, "/" separators */
  src: string;
  /** Absolute path */
  abs: string;
  /** Inside the project folder (outside, the preview cannot show it) */
  inside: boolean;
  /** Size in pixels, when known (not for SVG) */
  width?: number;
  height?: number;
}

export interface BindmdApi {
  system(): Promise<SystemInfo>;
  startup(): Promise<StartupInfo>;
  /** Path on disk of a file dropped on the window */
  pathForFile(file: File): string;
  getSettings(): Promise<AppSettings>;
  setSettings(patch: Partial<AppSettings>): Promise<AppSettings>;
  /** Shows the system dialog and opens the chosen file or folder; null if canceled */
  /** (`from`: workspace whose folder the dialog starts from) */
  openDialog(kind: 'file' | 'folder', from?: number): Promise<WorkspaceInfo | null>;
  /** "New file" / "New project" (start page): save dialog, then the new file or folder is opened */
  createNew(kind: 'file' | 'project'): Promise<WorkspaceInfo | null>;
  /** Opens a workspace beside those open (the same one opened again is read again and keeps its number) */
  openPath(path: string, asProject?: boolean): Promise<WorkspaceInfo>;
  /** Reloads a workspace (configuration, file list, tree) */
  reload(ws: number): Promise<WorkspaceInfo>;
  /** Writes the merged configuration into every source (bindmd.yaml, blocks), then reloads */
  alignConfig(ws: number): Promise<WorkspaceInfo>;
  close(ws: number): Promise<void>;
  /** "Generate PDF…": save dialog in the project root, then export (with `values`: the settings of the print panel) */
  exportPdf(ws: number, values?: PrintSettings): Promise<ExportOutcome>;
  /** Print panel: writes the settings into the configuration ("needsTarget": choose where to create it) */
  saveSettings(ws: number, values: PrintSettings, create?: { kind: 'yaml' } | { kind: 'block'; file: string }): Promise<SaveSettingsOutcome>;
  /** Print preview of the settings shown in the panel (not saved) */
  printPreview(ws: number, values: PrintSettings): Promise<PrintPreviewOutcome>;
  /** "Save PDF…" of the print preview */
  savePreview(): Promise<ExportOutcome>;
  /** The print preview was closed: its PDF can go */
  closePreview(): Promise<void>;
  /** "PDF folder" of the print panel: a folder chosen in the system dialog, relative to the root when inside it */
  pickOutputFolder(ws: number, current: string): Promise<string | null>;
  /** "Use the settings of another project": its settings (image paths from this root), read only; null = cancelled */
  settingsFrom(ws: number): Promise<{ values: PrintSettings; from: string; path: string } | null>;
  /** "Fix all": the fixes of the warnings of `kinds` (rule or code) in `files`; `texts` = open files with unsaved changes */
  fixAll(ws: number, files: string[], kinds: string[], texts: Record<string, string>): Promise<FixAllOutcome>;
  /** Moves the configuration between bindmd.yaml and the block of the main file */
  moveConfig(ws: number, to: 'yaml' | 'block'): Promise<SaveSettingsOutcome>;
  revealFile(path: string): Promise<void>;
  openFile(path: string): Promise<void>;
  removeRecent(path: string): Promise<AppSettings>;
  /** File or folder opened from outside (second instance, command line) */
  onWorkspace(cb: (ws: WorkspaceInfo) => void): () => void;
  /** File or folder to open, received from a second instance */
  onOpenRequest(cb: (path: string, asProject?: boolean) => void): () => void;
  onExportProgress(cb: (stage: ExportStage, message: string) => void): () => void;
  onSystemTheme(cb: (dark: boolean) => void): () => void;

  // Files of the workspaces, named by keys "<workspace id>/<path from its root>" ("/" separators; "<id>/" = the root)
  readFile(key: string): Promise<FileText>;
  writeFile(key: string, file: FileText): Promise<void>;
  /** "Save as" dialog next to the file `key` (proposed name `name`), then writes `file` there; its full path, or null */
  saveFileAs(key: string, name: string, file: FileText): Promise<string | null>;
  /** Files of a workspace (from the disk) with conflicts still marked in them, and how many */
  conflicts(ws: number): Promise<{ file: string; count: number }[]>;
  /** Returns the key of the new file or folder */
  createEntry(dirKey: string, name: string, kind: 'file' | 'folder'): Promise<string>;
  /** Returns the new key */
  renameEntry(key: string, newName: string): Promise<string>;
  trashEntry(key: string): Promise<void>;
  /** Context menu of the tree (native); resolves with the chosen action ('single': the file of a single-file workspace) */
  /** Context menu of the tree, at the mouse or at `at` (window coordinates, menu key) */
  treeMenu(key: string, kind: TreeNode['kind'] | 'root' | 'single', at?: { x: number; y: number }): Promise<TreeAction | null>;
  /** Right click on a tab: number of tabs; `single`: offer "Open as single file" */
  tabMenu(count: number, single: boolean): Promise<TabAction | null>;
  /** Warnings of a file of the workspace from its current text (markdownlint, links) */
  lintText(rel: string, text: string): Promise<WarningInfo[]>;
  /** Default on / off of every markdownlint rule */
  lintDefaults(): Promise<Record<string, boolean>>;
  /** "Image" dialog: system dialog to choose an image for the document `rel`; null if canceled */
  pickImage(rel: string): Promise<ImagePick | null>;
  /** Copies an image (outside the project) next to the document `rel`, never over a file */
  copyImage(rel: string, abs: string): Promise<ImagePick>;
  /** Automatic formatting of a Markdown text with the lint rules of the project */
  formatText(rel: string, text: string): Promise<string>;
  /** HTML of the live preview for the current text of a file */
  preview(rel: string, text: string): Promise<PreviewResult>;
  openExternal(url: string): Promise<void>;
  /** Opens the Windows page of the default apps, where BindMD can be chosen for .md files */
  openDefaultApps(): Promise<void>;
  /** Tells the main process whether there are unsaved changes (checked when the window closes) */
  setDirty(dirty: boolean): void;
  /** Closes the window after the interface handled the unsaved changes */
  closeWindow(): void;
  /** Paths changed on disk in a workspace (relative to its root) */
  onFilesChanged(cb: (ws: number, paths: string[]) => void): () => void;
  onCloseRequest(cb: () => void): () => void;
}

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
  /** markdownlint rules turned on or off by the user, only those that differ from the defaults (the project's
   *  .markdownlint file and lint.rules come first) */
  lintRules: Record<string, boolean>;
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
  lint: true,
  lintRules: {},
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
  kind: 'dir' | 'md' | 'yaml' | 'image';
  children?: TreeNode[];
  /** Markdown file included in the PDF */
  included?: boolean;
}

export interface WorkspaceInfo {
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
  /** No-lint markers of the configuration ("Turn off" writes them around the block of a warning) */
  lintMarkers: { start: string; stop: string };
}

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

export type TreeAction = 'newFile' | 'newFolder' | 'rename' | 'delete' | 'reveal';
export type UnsavedChoice = 'save' | 'discard' | 'cancel';

/** URL of the live preview page (served by the main process) */
export const PREVIEW_URL = 'bmd://app/assets/preview.html';

export type ExportStage = 'pandoc' | 'layout' | 'pages' | 'final' | 'overlay';

export type ExportOutcome =
  | { status: 'saved'; path: string; pages: number; seconds: number; warnings: WarningInfo[] }
  | { status: 'canceled' }
  | { status: 'error'; message: string; code?: 'busy' | 'pandoc' };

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
  openDialog(kind: 'file' | 'folder'): Promise<WorkspaceInfo | null>;
  openPath(path: string, asProject?: boolean): Promise<WorkspaceInfo>;
  /** Reloads the current workspace (configuration, file list, tree) */
  reload(): Promise<WorkspaceInfo | null>;
  /** Writes the merged configuration into every source (bindmd.yaml, blocks), then reloads */
  alignConfig(): Promise<WorkspaceInfo | null>;
  close(): Promise<void>;
  /** "Generate PDF…": save dialog in the project root, then export */
  exportPdf(): Promise<ExportOutcome>;
  revealFile(path: string): Promise<void>;
  openFile(path: string): Promise<void>;
  removeRecent(path: string): Promise<AppSettings>;
  /** File or folder opened from outside (second instance, command line) */
  onWorkspace(cb: (ws: WorkspaceInfo) => void): () => void;
  /** File or folder to open, received from a second instance */
  onOpenRequest(cb: (path: string, asProject?: boolean) => void): () => void;
  onExportProgress(cb: (stage: ExportStage, message: string) => void): () => void;
  onSystemTheme(cb: (dark: boolean) => void): () => void;

  // Files of the workspace (paths relative to the root, "/" separators)
  readFile(rel: string): Promise<FileText>;
  writeFile(rel: string, file: FileText): Promise<void>;
  createEntry(dirRel: string, name: string, kind: 'file' | 'folder'): Promise<string>;
  renameEntry(rel: string, newName: string): Promise<string>;
  trashEntry(rel: string): Promise<void>;
  /** Context menu of the tree (native); resolves with the chosen action */
  treeMenu(rel: string, kind: 'dir' | 'md' | 'yaml' | 'image' | 'root'): Promise<TreeAction | null>;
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
  /** Tells the main process whether there are unsaved changes (checked when the window closes) */
  setDirty(dirty: boolean): void;
  /** Closes the window after the interface handled the unsaved changes */
  closeWindow(): void;
  onFilesChanged(cb: (paths: string[]) => void): () => void;
  onCloseRequest(cb: () => void): () => void;
}

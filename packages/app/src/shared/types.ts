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
  openPdfAfterExport: boolean;
  autoUpdate: boolean;
  recent: RecentItem[];
}

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'system',
  theme: 'system',
  autosave: false,
  scrollSync: true,
  previewCodeColors: true,
  lint: true,
  openPdfAfterExport: true,
  autoUpdate: true,
  recent: [],
};

export const MAX_RECENT = 10;

export interface WarningInfo {
  source: string;
  severity: 'error' | 'warning' | 'info';
  message: string;
  file?: string;
  line?: number;
  rule?: string;
}

export interface TreeNode {
  name: string;
  /** Path relative to the workspace root, "/" separators */
  path: string;
  kind: 'dir' | 'md' | 'image';
  children?: TreeNode[];
  /** Markdown file included in the PDF */
  included?: boolean;
}

export interface WorkspaceInfo {
  /** Path that was opened: folder, or Markdown file */
  target: string;
  root: string;
  singleFile: boolean;
  /** The file that opened the folder as a project, when it holds the configuration block */
  blockFile?: string;
  title: string;
  version: string;
  /** Markdown files included in the PDF, in order */
  files: string[];
  config: { kind: 'yaml' | 'comment' | 'external' | 'none'; path?: string };
  warnings: WarningInfo[];
  tree: TreeNode[];
  /** The tree was cut because the folder holds too many files */
  treeTruncated: boolean;
}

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
  close(): Promise<void>;
  /** "Generate PDF…": save dialog in the project root, then export */
  exportPdf(): Promise<ExportOutcome>;
  revealFile(path: string): Promise<void>;
  openFile(path: string): Promise<void>;
  removeRecent(path: string): Promise<AppSettings>;
  /** File or folder opened from outside (second instance, command line) */
  onWorkspace(cb: (ws: WorkspaceInfo) => void): () => void;
  onOpenError(cb: (path: string, message: string) => void): () => void;
  onExportProgress(cb: (stage: ExportStage, message: string) => void): () => void;
  onSystemTheme(cb: (dark: boolean) => void): () => void;
}

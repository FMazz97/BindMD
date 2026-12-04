import type { Config } from './config/schema.js';

/** Files shipped with the program, resolved by the host (Electron app, VS Code extension, tests). */
export interface Resources {
  /** Folder with export.lua, github-pdf.css, code-colors.js */
  assetsDir: string;
  /** Folder with the embedded fonts */
  fontsDir: string;
  /** Pandoc executable */
  pandocPath: string;
}

export interface Warning {
  source: 'config' | 'pandoc' | 'print' | 'links' | 'lint' | 'project';
  severity: 'error' | 'warning' | 'info';
  message: string;
  /** Path relative to the project root, when known */
  file?: string;
  line?: number;
  rule?: string;
}

export type ConfigSource =
  | { kind: 'yaml'; path: string }
  | { kind: 'comment'; path: string }
  | { kind: 'external'; path: string }
  | { kind: 'none' };

export interface Project {
  /** Absolute project root */
  root: string;
  /** Opened as a single file rather than a folder */
  singleFile: boolean;
  /** Effective configuration (defaults merged with the user's values) */
  config: Config;
  configSource: ConfigSource;
  /** Markdown files included in the PDF, in order, relative to root with "/" separators */
  files: string[];
  /** Resolved document title and version */
  title: string;
  version: string;
  warnings: Warning[];
}

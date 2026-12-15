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
  /** Column (1-based) and length of the text concerned, when known */
  column?: number;
  length?: number;
  /** markdownlint rule (MD038, ...) */
  rule?: string;
  /** Code of the message, for the translated text of the interface; `args` fill its {0}, {1}, ... */
  code?: string;
  args?: (string | number)[];
  /** markdownlint fix: line `line` becomes `text` (null: the line is removed); `expect` is the line it was computed on */
  fix?: { line: number; text: string | null; expect: string };
}

export type ConfigSource =
  | { kind: 'yaml'; path: string }
  | { kind: 'comment'; path: string }
  | { kind: 'external'; path: string }
  | { kind: 'none' };

/**
 * One source of configuration, in hierarchy order: external file (command line), bindmd.yaml, block of the main
 * file (README.md, LEGGIMI.md, index.md, indice.md), blocks of the other files in print order.
 */
export interface ConfigLayer {
  level: 'external' | 'yaml' | 'main' | 'file';
  /** Absolute path of the file that holds it */
  path: string;
  /** Values as written, with image paths made relative to the project root */
  data: Record<string, unknown>;
}

export interface Project {
  /** Absolute project root */
  root: string;
  /** Opened as a single file rather than a folder */
  singleFile: boolean;
  /** Effective configuration (defaults merged with the user's values) */
  config: Config;
  /** Highest source of the configuration */
  configSource: ConfigSource;
  /** Every source, highest first: the configuration takes each key from the highest source that has it */
  configLayers: ConfigLayer[];
  /** More than one source, and they are not all equal to the merged configuration */
  configMisaligned: boolean;
  /** Markdown files included in the PDF, in order, relative to root with "/" separators */
  files: string[];
  /** Resolved document title and version */
  title: string;
  version: string;
  /** Resolved author: config.author, else from the latest Git tag (authorFromGit) */
  author: string;
  /** Resolved date: config.date, else (dateAuto) today or the day of the latest Git tag (dateFromTag); '' = none */
  date: string;
  /** Language of the document: config.lang, else `defaultLang` */
  lang: string;
  /** Language used when the configuration has none (the app's) */
  defaultLang: string;
  warnings: Warning[];
}

// Browser abstraction used for printing. The Electron app implements it with a hidden BrowserWindow;
// other hosts (tests, a future CLI without Electron) can implement it with puppeteer or similar.
// Code that runs in the page lives in plain JavaScript assets (assets/page.js), not in TypeScript functions,
// so that bundlers cannot change it.

export interface PdfOptions {
  widthMm: number;
  heightMm: number;
  margin: { top: number; bottom: number; left: number; right: number };
  printBackground: boolean;
}

export interface PrintPage {
  /** Evaluates a JavaScript expression in the page (promises are awaited) and returns its JSON result. */
  evaluate<T = unknown>(expression: string): Promise<T>;
  pdf(options: PdfOptions): Promise<Uint8Array>;
  close(): Promise<void>;
}

export interface Printer {
  /**
   * Opens a page with the "print" media type emulated and the given viewport (CSS pixels),
   * and waits for it to load.
   */
  open(url: string, viewport: { width: number; height: number }): Promise<PrintPage>;
}

/** Expression that calls window.__bindmd.<name>(...args) in the page. */
export function call(name: string, ...args: unknown[]): string {
  return `window.__bindmd.${name}(...${JSON.stringify(args)})`;
}

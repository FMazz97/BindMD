// Printer implementation on Electron: hidden BrowserWindow, "print" media emulated through the DevTools protocol.
import { BrowserWindow } from 'electron';
import type { PdfOptions, Printer, PrintPage } from '@bindmd/core';

const IN = 25.4;

export class ElectronPrinter implements Printer {
  async open(url: string, viewport: { width: number; height: number }): Promise<PrintPage> {
    const win = new BrowserWindow({
      show: false,
      width: viewport.width,
      height: viewport.height,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
    });
    const wc = win.webContents;
    // Links clicked in printed documents never open windows
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    await win.loadURL(url);
    // The DevTools commands hang if sent before the first navigation: they come after loading
    const dbg = wc.debugger;
    dbg.attach('1.3');
    await dbg.sendCommand('Emulation.setDeviceMetricsOverride', {
      width: viewport.width, height: viewport.height, deviceScaleFactor: 1, mobile: false,
    });
    await dbg.sendCommand('Emulation.setEmulatedMedia', { media: 'print' });

    return {
      evaluate: <T>(expression: string) => wc.executeJavaScript(expression, true) as Promise<T>,
      pdf: async (o: PdfOptions) => {
        const buf = await wc.printToPDF({
          pageSize: { width: o.widthMm / IN, height: o.heightMm / IN },
          margins: { top: o.margin.top / IN, bottom: o.margin.bottom / IN, left: o.margin.left / IN, right: o.margin.right / IN },
          printBackground: o.printBackground,
          preferCSSPageSize: false,
          displayHeaderFooter: false,
        });
        return new Uint8Array(buf);
      },
      close: async () => {
        if (dbg.isAttached()) dbg.detach();
        win.destroy();
      },
    };
  }
}

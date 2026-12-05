// Page geometry: the single source for paper size, margins, header and footer bands. Everything else (CSS @page,
// measuring viewport, page-break threshold, overlay layout) is derived from here.
import { existsSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { PAGE_SIZES, type Config, type Slot } from '../config/schema.js';
import type { Warning } from '../types.js';
import { imageSize } from './imagesize.js';

export const MM_PER_PX = 25.4 / 96;
export const PX_PER_MM = 96 / 25.4;

/** Header and footer constants, in millimetres (values of the original md2pdf output). */
export const BANDS = {
  headerLine: 12.5,        // separator line from the top edge, without logo
  headerTextAboveLine: 2,  // text baseline above the separator line (no logo)
  headerCapHeight: 0.714,  // cap height of Noto Sans, in em: with a logo the header texts line up with its top
  headerGap: 5.5,          // minimum space between the separator line and the text area
  logoTop: 4,              // logo distance from the top edge
  logoLineGap: 1.5,        // space between logo and separator line
  footerBaseline: 5.7,     // footer text baseline from the bottom edge
  footerImageBottom: 4,    // footer image distance from the bottom edge
  footerGap: 4,            // minimum space between the footer image and the text area
  maxBandRatio: 0.10,      // header and footer bands: at most 10% of the page height
  headerFontPt: 9,
  footerFontPt: 6.75,
};

export interface PlacedImage {
  path: string;
  widthMm: number;
  heightMm: number;
}

export interface Geometry {
  widthMm: number;
  heightMm: number;
  /** Effective margins of the text area (configuration, enlarged to make room for header and footer) */
  margin: { top: number; bottom: number; left: number; right: number };
  contentWidthMm: number;
  contentHeightMm: number;
  /** Separator line under the header, from the top edge */
  headerLineMm: number;
  /** Baseline of the header texts, from the top edge: just above the line, or level with the top of the logo */
  headerBaselineMm: number;
  logo: PlacedImage | null;
  footerImage: (PlacedImage & { slot: Slot }) | null;
}

const UNITS: Record<string, number> = { mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72, px: MM_PER_PX };

export function toMm(v: string | number, fallback: number): number {
  if (typeof v === 'number') return v;
  const m = /^\s*(-?[\d.]+)\s*(mm|cm|in|pt|px)?\s*$/i.exec(v);
  if (!m) return fallback;
  return parseFloat(m[1]) * UNITS[(m[2] ?? 'mm').toLowerCase()];
}

const IMAGE_EXT = ['svg', 'png', 'jpg', 'jpeg', 'webp', 'gif'];

/** Finds the logo or footer image: explicit path from the configuration, else bindmd/<name>.<ext> in the root. */
export function findLetterheadImage(root: string, configured: string, name: 'header' | 'footer', warnings: Warning[], configDir = root): string | null {
  if (configured.trim()) {
    const p = isAbsolute(configured) ? configured : resolve(configDir, configured);
    if (existsSync(p)) return p;
    warnings.push({ source: 'config', severity: 'warning', code: 'imageNotFound', args: [name, configured], message: `${name} image not found: ${configured}` });
    return null;
  }
  for (const ext of IMAGE_EXT) {
    const p = join(root, 'bindmd', `${name}.${ext}`);
    if (existsSync(p)) return p;
  }
  return null;
}

/** Scales an image to fit a box, never enlarging it beyond its natural size. */
async function place(path: string, maxW: number, maxH: number, warnings: Warning[]): Promise<PlacedImage | null> {
  const size = await imageSize(path);
  if (!size) {
    warnings.push({ source: 'config', severity: 'warning', code: 'imageUnreadable', args: [path], message: `unreadable image (PNG, JPEG, GIF, WebP or SVG expected): ${path}` });
    return null;
  }
  let w = size.width * MM_PER_PX;
  let h = size.height * MM_PER_PX;
  const k = Math.min(1, maxW / w, maxH / h);
  w *= k; h *= k;
  return { path, widthMm: w, heightMm: h };
}

/** Overlaps in the footer (page number, image, texts): the PDF is not made until they are fixed. */
export const FOOTER_CLASHES = new Set(['footerImageAndNumber', 'footerImageHidesText', 'footerNumberHidesText']);

/**
 * Problems of the settings that stop the export (overlaps in the footer). Checked before asking where to save, and
 * again by exportPdf.
 */
export async function blockingProblems(config: Config, root: string): Promise<Warning[]> {
  const warnings: Warning[] = [];
  await computeGeometry(config, root, warnings);
  return warnings.filter((w) => w.code && FOOTER_CLASHES.has(w.code));
}

/** The export was refused: the settings have problems to fix first (`problems`). */
export class ExportBlocked extends Error {
  constructor(readonly problems: Warning[]) {
    super(`fix the print settings first: ${problems.map((p) => p.message).join('; ')}`);
    this.name = 'ExportBlocked';
  }
}

export async function computeGeometry(config: Config, root: string, warnings: Warning[], configDir = root): Promise<Geometry> {
  let [w, h] = PAGE_SIZES[config.page.size.toUpperCase()] ?? PAGE_SIZES.A4;
  if (config.page.orientation === 'landscape') [w, h] = [h, w];
  const m = config.page.margins;
  const margin = {
    top: toMm(m.top, 18), bottom: toMm(m.bottom, 18), left: toMm(m.left, 16), right: toMm(m.right, 16),
  };
  const availW = w - margin.left - margin.right;
  const maxBand = h * BANDS.maxBandRatio;

  // Header: the line goes down to make room for the logo, at most to 10% of the page height
  let headerLine = BANDS.headerLine;
  let logo: PlacedImage | null = null;
  const logoPath = findLetterheadImage(root, config.header.logo, 'header', warnings, configDir);
  if (logoPath) {
    const maxH = maxBand - BANDS.logoTop - BANDS.logoLineGap;
    logo = await place(logoPath, availW / 3, maxH, warnings);
    if (logo) headerLine = Math.max(headerLine, BANDS.logoTop + logo.heightMm + BANDS.logoLineGap);
  }
  margin.top = Math.max(margin.top, headerLine + BANDS.headerGap);
  let headerBaseline = headerLine - BANDS.headerTextAboveLine;
  if (logo) {
    const logoY = headerLine - BANDS.logoLineGap - logo.heightMm;   // as drawn by page.js
    headerBaseline = Math.min(headerBaseline, logoY + BANDS.headerCapHeight * BANDS.headerFontPt * 25.4 / 72);
  }

  // Footer image: one of the three slots, at most 10% of the page height
  let footerImage: Geometry['footerImage'] = null;
  const imgPath = findLetterheadImage(root, config.footer.image, 'footer', warnings, configDir);
  if (imgPath) {
    const slot = config.footer.imagePosition;
    if (config.footer.pageNumber === slot) {
      warnings.push({ source: 'config', severity: 'error', code: 'footerImageAndNumber', args: [slot], message: `footer: the image and the page number are both in position "${slot}"` });
    }
    if (config.footer[slot].trim()) {
      warnings.push({ source: 'config', severity: 'error', code: 'footerImageHidesText', args: [slot], message: `footer: the image and a text are both in position "${slot}"` });
    }
    const placed = await place(imgPath, availW / 3, maxBand - BANDS.footerImageBottom, warnings);
    if (placed) {
      footerImage = { ...placed, slot };
      margin.bottom = Math.max(margin.bottom, BANDS.footerImageBottom + placed.heightMm + BANDS.footerGap);
    }
  }
  if (config.footer.pageNumber !== 'off' && config.footer[config.footer.pageNumber].trim()) {
    warnings.push({ source: 'config', severity: 'error', code: 'footerNumberHidesText', args: [config.footer.pageNumber], message: `footer: the page number and a text are both in position "${config.footer.pageNumber}"` });
  }

  return {
    widthMm: w,
    heightMm: h,
    margin,
    contentWidthMm: w - margin.left - margin.right,
    contentHeightMm: h - margin.top - margin.bottom,
    headerLineMm: headerLine,
    headerBaselineMm: headerBaseline,
    logo,
    footerImage,
  };
}

// Simplified drawing of the BindMD main window for the user guide, as SVG, in English and Italian.
//   node scripts/docs-images/main-window.ts        (or: npm run docs-images)
// Writes docs/images/main-window-en.svg and main-window-it.svg. Proportions, icons and colors follow the real window
// at about 1150 px wide (file tree and editor at their minimum width, A5 preview at 100%), drawn at 800 px with common
// fonts (Arial and a monospaced font), as plain <text>; the labels come from the app itself (packages/app/src/shared),
// so they stay in step with the interface. The numbered badges
// match the table under "The main window" / "La finestra principale" in docs/en/getting-started.md and
// docs/it/primi-passi.md. Needs Node.js 22.18 or later (TypeScript runs as it is).
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { t } from '../../packages/app/src/shared/i18n.ts';
import { ruleDescription, warningText } from '../../packages/app/src/shared/warnings.ts';

type Lang = 'en' | 'it';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/** Content of the sample document: the same in the editor (as Markdown) and in the preview */
const SAMPLE = {
  en: {
    title: 'My guide', folder: 'chapters', f1: '01-intro.md', f2: '02-usage.md', missing: '03-missing.md',
    h1: 'Introduction', p: ['BindMD turns ', 'Markdown', ' into a PDF with a cover,', 'a table of contents, a header and a footer.'],
    wrap: [' into a PDF', 'with a cover, a table of contents, a', 'header and a footer.'],
    preview: [' into a PDF with', 'a cover, a table of contents, a header', 'and a footer.'],
    tip: 'Tip', tipText: ' opens the print panel.', h2: 'To do',
    tasks: [['x', 0, 'Install BindMD'], ['-', 0, 'Write the chapters'], ['x', 1, 'Introduction'], [' ', 1, 'Daily use'], [' ', 0, 'Export the PDF']],
  },
  it: {
    title: 'La mia guida', folder: 'capitoli', f1: '01-intro.md', f2: '02-uso.md', missing: '03-mancante.md',
    h1: 'Introduzione', p: ['BindMD trasforma il ', 'Markdown', ' in un PDF con copertina,', 'indice, intestazione e piè di pagina.'],
    wrap: [' in un', 'PDF con copertina, indice, intestazione', 'e piè di pagina.'],
    preview: [' in un PDF', 'con copertina, indice, intestazione e piè', 'di pagina.'],
    tip: 'Suggerimento', tipText: ' apre il pannello Stampa.', h2: 'Da fare',
    tasks: [['x', 0, 'Installare BindMD'], ['-', 0, 'Scrivere i capitoli'], ['x', 1, 'Introduzione'], [' ', 1, 'Uso quotidiano'], [' ', 0, 'Esportare il PDF']],
  },
} as const;

// Colors of the light theme of the app (GitHub Primer)
const C = {
  ink: '#1f2328', muted: '#59636e', faint: '#818b98', line: '#d1d9e0', panel: '#f6f8fa', hover: '#eaeef2',
  blue: '#0969da', green: '#1f883d', red: '#cf222e', head: '#0550ae', strong: '#116329', select: '#ddf4ff',
};
// Fonts: common ones found on GitHub, Windows, macOS and Linux, not the fonts of the app, so the SVG stays plain text.
// Arial, Liberation Sans and Helvetica share the same widths; the monospaced fonts are at most 0.6 em wide.
const SANS = "Arial, 'Liberation Sans', Helvetica, sans-serif";
const MONO = "Consolas, Menlo, 'DejaVu Sans Mono', 'Liberation Mono', monospace";
/** Widths of Arial (and Liberation Sans) in thousandths of the font size, used to place text and check that it fits */
const ARIAL_CHARS = ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~àèéìòùÀÈÉÌÒÙ…·−×’';
const ARIAL = {
  normal: '278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,556,556,556,278,556,556,667,667,667,278,778,722,1000,333,584,584,222',
  bold: '278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,556,556,556,278,611,611,722,667,667,278,778,722,1000,333,584,584,278',
};
const widths = Object.fromEntries(Object.entries(ARIAL).map(([k, v]) => {
  const list = v.split(',').map(Number);
  return [k, new Map([...ARIAL_CHARS].map((ch, i) => [ch, list[i]]))];
})) as Record<'normal' | 'bold', Map<string, number>>;
/** Width of a text in px */
function measure(str: string, size: number, font = SANS, weight = 'normal'): number {
  if (font === MONO) return [...str].length * size * 0.6;
  const table = widths[weight === 'bold' ? 'bold' : 'normal'];
  let w = 0;
  for (const ch of str) w += table.get(ch) ?? 556;
  return (w * size) / 1000;
}

/** Canvas in its own units; the file is 800 px wide */
const W = 762, H = 454, OUT_W = 800;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function draw(lang: Lang): string {
  const s = SAMPLE[lang];
  const o: string[] = [];
  const add = (x: string) => o.push(x);
  const rect = (x: number, y: number, w: number, h: number, fill = 'none', stroke = 'none', rx = 0) =>
    add(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}"/>`);
  const line = (x1: number, y1: number, x2: number, y2: number, stroke = C.line, w = 1) =>
    add(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${w}"/>`);
  const path = (d: string, stroke = C.ink, fill = 'none', w = 1.2) =>
    add(`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`);
  const text = (x: number, y: number, str: string, o2: { size?: number; fill?: string; weight?: string; font?: string; anchor?: string; italic?: boolean; strike?: boolean; spacing?: number } = {}) => {
    const size = o2.size ?? 11, font = o2.font ?? SANS, fill = o2.fill ?? C.ink;
    const attrs = [`x="${+x.toFixed(1)}"`, `y="${+y.toFixed(1)}"`];
    if (size !== 11) attrs.push(`font-size="${size}"`);
    if (fill !== C.ink) attrs.push(`fill="${fill}"`);
    if (font !== SANS) attrs.push(`font-family="${font}"`);
    if (o2.weight === 'bold') attrs.push('font-weight="bold"');
    if (o2.italic) attrs.push('font-style="italic"');
    if (o2.anchor && o2.anchor !== 'start') attrs.push(`text-anchor="${o2.anchor}"`);
    if (o2.spacing) attrs.push(`letter-spacing="${o2.spacing}"`);
    add(`<text ${attrs.join(' ')}>${esc(str)}</text>`);
    if (o2.strike) {
      const w = measure(str, size, font, o2.weight);
      const x0 = o2.anchor === 'middle' ? x - w / 2 : o2.anchor === 'end' ? x - w : x;
      line(x0 - 1, y - size * 0.3, x0 + w + 1, y - size * 0.3, fill, size * 0.08);
    }
  };
  /** Text made of differently styled pieces, on one line; returns where it ends */
  const spans = (x: number, y: number, parts: [string, string?, string?][], size = 11, font = MONO) => {
    const fam = font === SANS ? '' : ` font-family="${font}"`;
    add(`<text x="${+x.toFixed(1)}" y="${+y.toFixed(1)}" font-size="${size}"${fam} xml:space="preserve">` +
      parts.map(([str, fill, weight]) => {
        const a = (fill && fill !== C.ink ? ` fill="${fill}"` : '') + (weight === 'bold' ? ' font-weight="bold"' : '');
        return a ? `<tspan${a}>${esc(str)}</tspan>` : esc(str);
      }).join('') + '</text>');
    return x + parts.reduce((w, [str, , weight]) => w + measure(str, size, font, weight), 0);
  };
  const textWidth = (str: string, size = 11) => measure(str, size);
  /** Reports text that would go past a right edge: long lines must be wrapped by hand in SAMPLE */
  const fits = (end: number, edge: number, what: string) => {
    if (end > edge) console.warn(`${lang}: ${what} goes ${Math.ceil(end - edge)} px past its area`);
  };

  // ---- icons (16 × 16 box at x, y) ----
  const icon = {
    file: (x: number, y: number, c = C.muted) => path(`M${x + 3.5} ${y + 2} h5.5 l3.5 3.5 v8.5 h-9 z M${x + 9} ${y + 2} v3.5 h3.5`, c),
    folder: (x: number, y: number, c = C.ink) => path(`M${x + 2} ${y + 4} h4.5 l1.5 1.5 h6 v7.5 h-12 z`, c),
    save: (x: number, y: number, c = C.faint) => path(`M${x + 2.5} ${y + 2.5} h8.5 l2.5 2.5 v8.5 h-11 z M${x + 5} ${y + 2.5} v3 h5 v-3 M${x + 5} ${y + 13.5} v-4 h6 v4`, c),
    undo: (x: number, y: number, flip = false) => {
      const d = flip ? `M${x + 12} ${y + 6.5} h-5.5 a3.5 3.5 0 0 0 0 7 h3 M${x + 10} ${y + 4} l2.5 2.5 l-2.5 2.5`
        : `M${x + 4} ${y + 6.5} h5.5 a3.5 3.5 0 0 1 0 7 h-3 M${x + 6} ${y + 4} l-2.5 2.5 l2.5 2.5`;
      path(d, C.muted);
    },
    printer: (x: number, y: number) => path(`M${x + 4.5} ${y + 6} v-3.5 h7 v3.5 M${x + 4.5} ${y + 11} h-2.5 v-5 h12 v5 h-2.5 M${x + 4.5} ${y + 9.5} h7 v4.5 h-7 z`, '#ffffff'),
    gear: (x: number, y: number, c = C.ink, k = 1) => {
      const cx = x + 8, cy = y + 8;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        line(cx + Math.cos(a) * 4.5 * k, cy + Math.sin(a) * 4.5 * k, cx + Math.cos(a) * 6.5 * k, cy + Math.sin(a) * 6.5 * k, c, 2 * k);
      }
      add(`<circle cx="${cx}" cy="${cy}" r="${4.3 * k}" fill="none" stroke="${c}" stroke-width="${1.4 * k}"/><circle cx="${cx}" cy="${cy}" r="${1.6 * k}" fill="${c}"/>`);
    },
    caret: (x: number, y: number, c = C.ink) => path(`M${x} ${y} l2.5 2.5 l2.5 -2.5`, c, 'none', 1),
    chevron: (x: number, y: number, right: boolean) => path(right ? `M${x} ${y} l4 4 l-4 4` : `M${x + 4} ${y} l-4 4 l4 4`, C.muted, 'none', 1.4),
    warning: (x: number, y: number) => { path(`M${x + 8} ${y + 2.5} l6 10.5 h-12 z`, '#9a6700'); line(x + 8, y + 7, x + 8, y + 9.5, '#9a6700', 1.3); add(`<circle cx="${x + 8}" cy="${y + 11.3}" r=".8" fill="#9a6700"/>`); },
  };

  /** Width of the small menu arrow joined to a toolbar button (recent files, save menu, list of actions) */
  const ARROW = 13;
  /**
   * Bordered button, as in the formatting bar and the toolbar; returns its right edge. With `menu` the button carries
   * a small arrow on its right, inside the same outline and after a short divider, as in the app.
   */
  const button = (x: number, y: number, w: number, h: number, inner: (cx: number, cy: number) => void, fill = '#ffffff', stroke = C.line, menu = false, disabled = false) => {
    const total = w + (menu ? ARROW : 0);
    rect(x + 0.5, y + 0.5, total - 1, h - 1, fill, stroke, 5);
    inner(x + w / 2, y + h / 2);
    if (menu) {
      line(x + w, y + 5, x + w, y + h - 5, C.line);
      icon.caret(x + w + ARROW / 2 - 2.5, y + h / 2 - 1, disabled ? C.faint : C.muted);
    }
    return x + total;
  };
  const labelButton = (x: number, y: number, label: string, ic?: (x: number, y: number) => void, h = 20, disabled = false, menu = false) => {
    const w = (ic ? 28 : 16) + textWidth(label, 11);
    return button(x, y, w, h, () => {
      ic?.(x + 5, y + h / 2 - 8);
      text(x + (ic ? 23 : 8), y + h / 2 + 4, label, { fill: disabled ? C.faint : C.ink });
    }, '#ffffff', C.line, menu, disabled);
  };
  const badge = (x: number, y: number, n: number) => {
    add(`<circle cx="${x}" cy="${y}" r="9.5" fill="${C.blue}" stroke="#ffffff" stroke-width="2"/>`);
    text(x, y + 3.8, String(n), { size: 11, fill: '#ffffff', weight: 'bold', anchor: 'middle' });
  };

  add(`<svg xmlns="http://www.w3.org/2000/svg" width="${OUT_W}" height="${Math.round((H * OUT_W) / W)}" viewBox="0 0 ${W} ${H}" font-family="${SANS}" font-size="11" fill="${C.ink}">`);
  add(`<rect width="${W}" height="${H}" rx="8" fill="#ffffff" stroke="${C.line}"/>`);

  // ---- layout ----
  const TB = 30;            // toolbar height
  const SB = 163;           // sidebar width
  const XE = SB;            // editor left
  const XP = 455;           // preview left (the editor is at its minimum width)
  const YW = 386;           // top of the warnings panel
  const TABS = 22;          // tab bar height

  // toolbar
  add(`<path d="M0 8 a8 8 0 0 1 8 -8 H${W - 8} a8 8 0 0 1 8 8 V${TB} H0 Z" fill="${C.panel}"/>`);
  line(0, TB, W, TB);
  let x = labelButton(6, 5, t(lang, 'openFile'), (a, b) => icon.file(a, b, C.ink), 20, false, true) + 6;
  x = labelButton(x, 5, t(lang, 'openFolder'), icon.folder, 20, false, true) + 9;
  line(x, 7, x, 23); x += 9;
  x = labelButton(x, 5, t(lang, 'save'), icon.save, 20, true, true) + 6;
  x = button(x, 5, 22, 20, (cx, cy) => icon.undo(cx - 8, cy - 8), '#ffffff', C.line, true) + 4;
  button(x, 5, 22, 20, (cx, cy) => icon.undo(cx - 8, cy - 8, true), '#ffffff', C.line, true);
  button(W - 28, 5, 22, 20, (cx, cy) => icon.gear(cx - 8, cy - 8));
  const pw = 30 + textWidth(t(lang, 'print'), 11);
  button(W - 36 - pw, 5, pw, 20, () => { icon.printer(W - 36 - pw + 6, 7); text(W - 36 - pw + 25, 19, t(lang, 'print'), { fill: '#ffffff' }); }, C.green, C.green);

  // sidebar: project summary and tree
  rect(0, TB, SB, YW - TB, C.panel);
  line(SB, TB, SB, YW);
  text(10, TB + 17, t(lang, 'project').toUpperCase(), { size: 9, fill: C.muted, spacing: 0.4 });
  text(10, TB + 32, s.title, { size: 12, weight: 'bold' });
  text(10, TB + 45, `1.2.0 · ${t(lang, 'filesInPdf', 3)}`, { size: 9.5, fill: C.muted });
  text(10, TB + 57, t(lang, 'configYaml'), { size: 9.5, fill: C.muted });
  line(0, TB + 66, SB, TB + 66);
  const row = (i: number) => TB + 83 + i * 17;
  path(`M8 ${row(0) - 6} l3 3 l3 -3`, C.muted, 'none', 1.2);
  text(19, row(0), s.folder);
  for (const [i, name] of [[1, s.f1], [2, s.f2]] as const) { icon.file(16, row(i) - 12); text(33, row(i), name); }
  icon.gear(4, row(3) - 12, C.muted, 0.8); text(21, row(3), 'bindmd.yaml');
  rect(0, row(4) - 12, SB - 1, 17, C.hover); rect(0, row(4) - 12, 2.5, 17, C.blue);
  icon.file(4, row(4) - 12); text(21, row(4), 'README.md');

  // tabs
  rect(XE + 1, TB, XP - XE - 1, TABS, C.panel);
  line(XE, TB + TABS, XP, TB + TABS);
  rect(XE + 1, TB, 108, TABS + 1, '#ffffff');
  rect(XE + 1, TB + TABS - 1.5, 108, 2, C.blue);
  line(XE + 109, TB, XE + 109, TB + TABS);
  icon.file(XE + 6, TB + 3);
  text(XE + 23, TB + 15, 'README.md');
  path(`M${XE + 95} ${TB + 8} l5 5 M${XE + 100} ${TB + 8} l-5 5`, C.muted, 'none', 1.1);

  // formatting bar, on two rows as in a narrow editor; the second row starts under Bold
  const F1 = TB + TABS + 5, F2 = F1 + 21, BH = 17;
  icon.chevron(XE + 7, F1 + 4.5, false);
  let fx = XE + 19;
  const fb = (w: number, inner: (cx: number, cy: number) => void, y = F1) => { const r = button(fx, y, w, BH, inner); fx = r + 2.5; };
  const glyph = (str: string, style: { italic?: boolean; strike?: boolean } = {}, weight = 'normal') => (cx: number, cy: number) =>
    text(cx, cy + 4, str, { size: 11, weight, anchor: 'middle', ...style });
  const withCaret = (inner: (cx: number, cy: number) => void) => (cx: number, cy: number) => { inner(cx - 3.5, cy); icon.caret(cx + 4.5, cy - 1); };
  fb(20, glyph('B', {}, 'bold'));
  fb(20, glyph('I', { italic: true }));
  fb(20, glyph('S', { strike: true }));
  fb(20, (cx, cy) => path(`M${cx - 2} ${cy - 3.5} l-3.5 3.5 l3.5 3.5 M${cx + 2} ${cy - 3.5} l3.5 3.5 l-3.5 3.5`));
  fb(27, withCaret((cx, cy) => { rect(cx - 5.5, cy - 4.5, 11, 9, 'none', C.ink, 1.5); path(`M${cx - 2.5} ${cy - 1.5} l-1.5 1.5 l1.5 1.5 M${cx + 1} ${cy + 1.5} h2`, C.ink, 'none', 1); }));
  fb(27, withCaret(glyph('Aa')));
  fx += 3; line(fx - 3, F1 + 2, fx - 3, F1 + BH - 2); fx += 3;
  fb(27, withCaret((cx, cy) => { line(cx - 5, cy - 4, cx - 5, cy + 4, C.ink, 1.5); for (const d of [-3, 0, 3]) line(cx - 2, cy + d, cx + 5, cy + d, C.ink, 1); }));
  fb(27, withCaret((cx, cy) => { rect(cx - 5.5, cy - 4.5, 11, 9, 'none', C.ink, 1.5); line(cx - 5.5, cy - 1.5, cx + 5.5, cy - 1.5, C.ink); line(cx, cy - 4.5, cx, cy + 4.5, C.ink); }));
  fb(20, (cx, cy) => { rect(cx - 5.5, cy - 4.5, 11, 9, 'none', C.ink, 1.5); path(`M${cx - 4.5} ${cy + 3.5} l3 -3.5 l2 2 l1.5 -1.5 l3 3`, C.ink, 'none', 1); });
  fb(20, (cx, cy) => { path(`M${cx - 5} ${cy - 4.5} l2 2 l-2 2`, C.ink, 'none', 1.1); line(cx - 1, cy - 2.5, cx + 5, cy - 2.5, C.ink); line(cx - 3, cy + 1, cx + 5, cy + 1, C.ink); line(cx - 3, cy + 4, cx + 3, cy + 4, C.ink); });
  fx = XE + 19;
  fb(20, (cx, cy) => { for (const d of [-3.5, 0, 3.5]) { add(`<circle cx="${cx - 4}" cy="${cy + d}" r="1.1" fill="${C.ink}"/>`); line(cx - 1, cy + d, cx + 5, cy + d, C.ink); } }, F2);
  fb(20, (cx, cy) => { for (const [i, d] of [-3.5, 0, 3.5].entries()) { text(cx - 4, cy + d + 1.8, String(i + 1), { size: 5, weight: 'bold', anchor: 'middle' }); line(cx - 1, cy + d, cx + 5, cy + d, C.ink); } }, F2);
  fb(27, withCaret((cx, cy) => { rect(cx - 5.5, cy - 4.5, 4, 4, 'none', C.ink, 1); rect(cx - 5.5, cy + 1, 4, 4, 'none', C.ink, 1); line(cx, cy - 2.5, cx + 5, cy - 2.5, C.ink); line(cx, cy + 3, cx + 5, cy + 3, C.ink); }), F2);
  fx += 3; line(fx - 3, F2 + 2, fx - 3, F2 + BH - 2); fx += 3;
  fb(20, (cx, cy) => { path(`M${cx - 2} ${cy - 2.5} l-2.5 2.5 l2.5 2.5`, C.ink, 'none', 1); for (const d of [-4, 0, 4]) line(cx + 1, cy + d, cx + 5, cy + d, C.ink); line(cx - 5, cy - 4, cx + 5, cy - 4, C.ink); }, F2);
  fb(20, (cx, cy) => { path(`M${cx - 5} ${cy - 2.5} l2.5 2.5 l-2.5 2.5`, C.ink, 'none', 1); for (const d of [0]) line(cx + 1, cy + d, cx + 5, cy + d, C.ink); line(cx - 5, cy - 4, cx + 5, cy - 4, C.ink); line(cx - 5, cy + 4, cx + 5, cy + 4, C.ink); }, F2);
  const fmt = t(lang, 'fmtDocument');
  const fmtW = 26 + textWidth(fmt, 10.5);
  const fmtX = XP - 9 - fmtW;
  button(fmtX, F2, fmtW, BH, () => { for (const [d, l] of [[-3.5, 8], [0, 6], [3.5, 8]]) line(fmtX + 7, F2 + BH / 2 + d, fmtX + 7 + l, F2 + BH / 2 + d, C.ink); text(fmtX + 21, F2 + 12.5, fmt, { size: 10.5 }); });
  const YT = F2 + BH + 6;   // top of the editor text
  line(XE, YT, XP, YT);

  // editor: Markdown of the sample, with the colors of the editor
  // null: the next row continues the previous line (wrapped, no line number)
  const md: ([string, string?, string?][] | null)[] = [
    [['# ', C.faint], [s.h1, C.head, 'bold']],
    [],
    [[s.p[0]], ['**', C.faint], [s.p[1], C.red, 'bold'], ['**', C.faint], [s.wrap[0]]],
    null, [[s.wrap[1]]], null, [[s.wrap[2]]],
    [],
    [['> ', C.faint], ['[!TIP]', C.muted]],
    [['> ', C.faint], ['**', C.faint], ['Ctrl+P', C.ink, 'bold'], ['**', C.faint], [s.tipText]],
    [],
    [['## ', C.faint], [s.h2, C.head, 'bold']],
    [],
    ...s.tasks.map(([st, lvl, label]): [string, string?, string?][] => [[`${'  '.repeat(lvl)}- `, C.faint], [`[${st}]`, st === '-' ? C.faint : C.ink], [` ${label}`]]),
  ];
  const LH = 15.5;
  rect(XE + 1, YT + 4, XP - XE - 2, LH, C.panel);
  let n = 0, wrapped = false, ry = YT + 15;
  for (const parts of md) {
    if (parts === null) { wrapped = true; continue; }
    if (!wrapped) { n++; text(XE + 22, ry, String(n), { size: 10, fill: n === 1 ? C.ink : C.faint, font: MONO, anchor: 'end' }); }
    wrapped = false;
    if (parts.length) fits(spans(XE + 32, ry, parts, 10), XP - 8, `editor line ${n}`);
    ry += LH;
  }
  line(XP, TB, XP, YW);

  // preview: the same document as it will be printed, zoom 100%
  const PX = XP + 22;
  text(W - 79, TB + 18, '−', { size: 11, fill: C.faint, anchor: 'middle' });
  text(W - 54, TB + 18, '100%', { size: 9.5, fill: C.faint, anchor: 'middle' });
  text(W - 30, TB + 18, '+', { size: 11, fill: C.faint, anchor: 'middle' });
  icon.chevron(W - 15, TB + 10, true);
  let y = TB + 48;
  text(PX, y, s.h1, { size: 21, weight: 'bold' });
  line(PX, y + 9, W - 22, y + 9);
  y += 32;
  fits(spans(PX, y, [[s.p[0]], [s.p[1], C.ink, 'bold'], [s.preview[0]]], 11, SANS), W - 22, 'preview paragraph');
  for (const [i, str] of [s.preview[1], s.preview[2]].entries()) { text(PX, y + 17 * (i + 1), str); fits(PX + textWidth(str), W - 22, 'preview paragraph'); }
  y += 55;
  rect(PX, y, 3, 38, C.green);
  text(PX + 14, y + 14, s.tip, { weight: 'bold', fill: C.green });
  spans(PX + 14, y + 31, [['Ctrl+P', C.ink, 'bold'], [s.tipText]], 11, SANS);
  y += 66;
  text(PX, y, s.h2, { size: 16, weight: 'bold' });
  line(PX, y + 8, W - 22, y + 8);
  y += 27;
  for (const [st, lvl, label] of s.tasks) {
    const bx = PX + 4 + lvl * 16;
    if (st === ' ') rect(bx, y - 8.5, 9, 9, '#ffffff', C.faint, 2);
    else {
      rect(bx, y - 8.5, 9, 9, C.blue, C.blue, 2);
      if (st === 'x') path(`M${bx + 2} ${y - 4} l2 2 l3.2 -4`, '#ffffff', 'none', 1.4);
      else line(bx + 2.2, y - 4, bx + 6.8, y - 4, '#ffffff', 1.6);
    }
    text(bx + 15, y, label);
    y += 18;
  }

  // warnings panel
  rect(0.5, YW, W - 1, H - YW - 0.5, C.panel);
  add(`<path d="M0 ${YW} H${W} V${H - 8} a8 8 0 0 1 -8 8 H8 a8 8 0 0 1 -8 -8 Z" fill="${C.panel}" stroke="${C.line}"/>`);
  line(0, YW, W, YW);
  icon.warning(6, YW + 4);
  const wt = t(lang, 'warnings');
  text(26, YW + 16, wt);
  text(30 + textWidth(wt), YW + 16, ' (2)', { fill: C.muted });
  const fixAllX = 44 + textWidth(wt) + textWidth(' (2)');
  const fixAllEnd = labelButton(fixAllX, YW + 4, t(lang, 'fixAll'), undefined, 17);
  const ps = t(lang, 'warningsSettings');
  labelButton(W - 22 - 18 - textWidth(ps), YW + 4, ps, (a, b) => { add(`<g transform="translate(${a + 1} ${b + 1}) scale(.85)">`); icon.gear(0, 0); add('</g>'); }, 17);
  line(0, YW + 25, W, YW + 25);
  const file = `${s.folder}/${s.f2}`;
  const rows: [string, string, string, boolean][] = [
    ['5', `${file} MD012`, ruleDescription(lang, 'MD012'), true],
    ['6', file, warningText(lang, { code: 'linkFileMissing', args: [s.missing], message: '' } as never), false],
  ];
  const msgX = 46 + Math.max(...rows.map(([, where]) => textWidth(where, 10))) + 14;
  rows.forEach(([ln, where, msg, buttons], i) => {
    const ry = YW + 41 + i * 18;
    text(26, ry, ln, { size: 10, fill: C.muted, anchor: 'end' });
    add(`<circle cx="36" cy="${ry - 3.5}" r="3" fill="#bf8700"/>`);
    text(46, ry, where, { size: 10, fill: C.muted });
    text(msgX, ry, msg, { size: 10 });
    if (buttons) {
      const bx = labelButton(msgX + 8 + textWidth(msg, 10), ry - 12, t(lang, 'lintFix'), undefined, 16) + 4;
      labelButton(bx, ry - 12, t(lang, 'lintDisable'), undefined, 16);
    }
  });

  // numbered badges, as in the table of the guide
  badge(W - 36 - pw - 14, 15, 1);
  badge(SB - 14, TB + 16, 2);
  badge(SB - 14, row(0) - 4, 3);
  badge(XE + 123, TB + 11, 4);
  badge(fmtX - 14, F2 + BH / 2, 5);
  badge(XP - 16, YT + 13, 6);
  badge(W - 100, TB + 14, 7);
  badge(fixAllEnd + 14, YW + 12.5, 8);

  add('</svg>');
  return o.join('\n');
}

const out = join(root, 'docs/images');
mkdirSync(out, { recursive: true });
for (const lang of ['en', 'it'] as const) {
  const file = join(out, `main-window-${lang}.svg`);
  writeFileSync(file, draw(lang));
  console.log(file);
}

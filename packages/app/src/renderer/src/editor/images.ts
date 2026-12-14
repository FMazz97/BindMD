// Images in the editor ("Image" button): the text of an image from the choices of the dialog, the image under the
// cursor (to edit it), and its insertion.
//  - no size, no caption and on the left: plain Markdown, ![alt](file), which can stay inside a line of text;
//  - otherwise HTML, as GitHub also reads it: <p align="center"> <img src alt width height><br> <sub>caption</sub> </p>,
//    on lines of its own with a blank line before and after (an HTML block goes on to the first blank line), between
//    the markers that turn MD033 (HTML in the text) off. export.lua turns it into the image with its size, alignment
//    and caption, in the preview and in the PDF.
import type { EditorState } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { markerComment, startLineRe, stopLineRe, type LintMarkers } from './lint';

export type ImageAlign = 'left' | 'center' | 'right';

export interface ImageSpec {
  /** Path from the document ("/" separators), or a web address */
  src: string;
  alt: string;
  align: ImageAlign;
  /** "300" (pixels), "50%" (of the text width) or "" (original size) */
  width: string;
  /** "200" (pixels) or "" (in proportion) */
  height: string;
  /** Text under the image (<sub>), "" for none */
  caption: string;
}

/** Image found in the text: its range and what it says. */
export interface ImageTarget { from: number; to: number; block: boolean; spec: ImageSpec }

const escAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const unescAttr = (s: string) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const escText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAlt = (s: string) => s.replace(/([\\[\]])/g, '\\$1');
const unescAlt = (s: string) => s.replace(/\\([\\[\]])/g, '$1');
/** Address in Markdown: between <...> when it has spaces or brackets, which would end it (CommonMark), so the path
 *  stays as it is; %20 written by earlier versions or by hand is still read */
const mdSrc = (s: string) => (/[\s()]/.test(s) ? `<${s}>` : s);
const decSrc = (s: string) => s.replace(/%20/g, ' ');

/** The HTML block between the markers that turn MD033 off (markdownlint would report the HTML) */
export const wrapNoHtmlLint = (text: string, m: LintMarkers) => `${markerComment(m.start, ['MD033'])}\n${text}\n${markerComment(m.stop, ['MD033'])}`;

/** Text of an image; `block` when it needs lines of its own (HTML). */
export function imageMarkup(s: ImageSpec): { text: string; block: boolean } {
  // in HTML the address is in quotes: spaces stay as they are
  const src = s.src.trim();
  const caption = s.caption.trim();
  if (!s.width && !s.height && !caption && s.align === 'left') return { text: `![${escAlt(s.alt.trim())}](${mdSrc(src)})`, block: false };
  const attrs = [`src="${escAttr(src)}"`, `alt="${escAttr(s.alt.trim())}"`];
  if (s.width) attrs.push(`width="${s.width}"`);
  if (s.height) attrs.push(`height="${s.height}"`);
  const img = `  <img ${attrs.join(' ')}>`;
  const lines = caption ? [`${img}<br>`, `  <sub>${escText(caption)}</sub>`] : [img];
  return { text: [`<p align="${s.align}">`, ...lines, '</p>'].join('\n'), block: true };
}

const attrOf = (tag: string, name: string): string | undefined => {
  const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
  return m ? unescAttr(m[1] ?? m[2] ?? m[3]) : undefined;
};

const MD_IMAGE_RE = /!\[((?:[^[\]\\]|\\.)*)\]\(\s*(<[^>]*>|[^\s)]+)(?:\s+"[^"]*")?\s*\)/g;
const HTML_IMAGE_RE = /^\s*(?:<(p|div)\b([^>]*)>\s*)?(<img\b[^>]*>)\s*(?:<br\s*\/?>\s*)?(?:<sub>([\s\S]*?)<\/sub>\s*)?(?:<\/(p|div)>)?\s*$/i;
const COMMENT_LINE = /^\s*<!--.*-->\s*$/;

/** The image under the cursor: an HTML image block around it, or a Markdown image on its line. */
export function imageAt(state: EditorState, pos = state.selection.main.head): ImageTarget | null {
  const doc = state.doc;
  const line = doc.lineAt(pos);
  if (line.text.trim() && !COMMENT_LINE.test(line.text)) {
    // the block of non-blank lines around the cursor, without the comment lines (lint markers) at its ends
    let first = line.number;
    let last = line.number;
    const inBlock = (n: number) => doc.line(n).text.trim() && !COMMENT_LINE.test(doc.line(n).text);
    while (first > 1 && inBlock(first - 1) && line.number - first < 8) first--;
    while (last < doc.lines && inBlock(last + 1) && last - line.number < 8) last++;
    const from = doc.line(first).from;
    const to = doc.line(last).to;
    const m = HTML_IMAGE_RE.exec(state.sliceDoc(from, to));
    if (m && !!m[1] === !!m[5]) {
      const tag = m[3];
      const align = (attrOf(m[2] ?? '', 'align') ?? attrOf(tag, 'align') ?? 'left').toLowerCase();
      return {
        from, to, block: true,
        spec: {
          src: decSrc(attrOf(tag, 'src') ?? ''), alt: attrOf(tag, 'alt') ?? '',
          align: align === 'center' || align === 'right' ? align : 'left',
          width: (attrOf(tag, 'width') ?? '').replace(/px$/i, ''), height: (attrOf(tag, 'height') ?? '').replace(/px$/i, ''),
          caption: unescAttr((m[4] ?? '').replace(/\s+/g, ' ').trim()),
        },
      };
    }
  }
  for (const m of line.text.matchAll(MD_IMAGE_RE)) {
    const from = line.from + (m.index ?? 0);
    const to = from + m[0].length;
    if (pos < from || pos > to) continue;
    return { from, to, block: false, spec: { src: decSrc(m[2].replace(/^<|>$/g, '')), alt: unescAlt(m[1]), align: 'left', width: '', height: '', caption: '' } };
  }
  return null;
}

/**
 * Lines right above and below `from`..`to` that turn MD033 off and on again (BindMD markers or markdownlint
 * comments): `own` when they are only about MD033, so they can go with the HTML.
 */
function noHtmlLintAround(state: EditorState, from: number, to: number, markers: LintMarkers): { from: number; to: number; own: boolean } | null {
  const doc = state.doc;
  const first = doc.lineAt(from).number;
  const last = doc.lineAt(to).number;
  if (first < 2 || last >= doc.lines) return null;
  const above = doc.line(first - 1);
  const below = doc.line(last + 1);
  // BindMD's markers, the project's, markdownlint's comments
  const opens = startLineRe({ ...markers, known: [...(markers.known ?? []), { start: 'markdownlint-disable', stop: 'markdownlint-enable' }] }).exec(above.text);
  const closes = stopLineRe({ ...markers, known: [...(markers.known ?? []), { start: 'markdownlint-disable', stop: 'markdownlint-enable' }] }).exec(below.text);
  if (!opens || !closes) return null;
  const rules = (s: string) => s.split(/[\s,]+/).filter(Boolean).map((r) => r.toUpperCase());
  const r = rules(opens[2]);
  if (r.length && !r.includes('MD033')) return null;
  return { from: above.from, to: below.to, own: r.length === 1 && rules(closes[2]).join() === 'MD033' };
}

/** Writes the image: over `target` when editing one, else at the cursor (a block goes on lines of its own). */
export function insertImage(view: EditorView, spec: ImageSpec, target: ImageTarget | null, markers: LintMarkers): boolean {
  const { state } = view;
  const doc = state.doc;
  const m = imageMarkup(spec);
  const sel = state.selection.main;
  // an HTML block already between MD033 markers keeps them; a Markdown image takes them away with the HTML
  const around = target?.block ? noHtmlLintAround(state, target.from, target.to, markers) : null;
  if (!m.block) {
    const range = around?.own ? around : target ?? sel;
    view.dispatch({ changes: { from: range.from, to: range.to, insert: m.text }, selection: { anchor: range.from + m.text.length }, scrollIntoView: true, userEvent: 'input' });
    view.focus();
    return true;
  }
  if (around) {
    view.dispatch({ changes: { from: target!.from, to: target!.to, insert: m.text }, selection: { anchor: target!.from + m.text.length }, scrollIntoView: true, userEvent: 'input' });
    view.focus();
    return true;
  }
  const text = wrapNoHtmlLint(m.text, markers);
  const blank = (n: number) => n < 1 || n > doc.lines || !doc.line(n).text.trim();
  const at = target ? target.from : sel.head;
  const line = doc.lineAt(at);
  const alone = target && (target.block || line.text.trim() === state.sliceDoc(target.from, target.to).trim());
  if (alone || !line.text.trim()) {
    // the lines of the image (or the empty line of the cursor) become the block
    const first = line;
    const last = doc.lineAt(target ? target.to : at);
    const lead = blank(first.number - 1) ? '' : '\n';
    const tail = last.number === doc.lines || !blank(last.number + 1) ? '\n' : '';
    view.dispatch({
      changes: { from: first.from, to: last.to, insert: lead + text + tail },
      selection: { anchor: first.from + lead.length + text.length }, scrollIntoView: true, userEvent: 'input',
    });
  } else {
    // in a line of text: the block goes under the line (a Markdown image being edited leaves the line)
    const tail = line.number === doc.lines || !blank(line.number + 1) ? '\n' : '';
    const changes = state.changes([...(target ? [{ from: target.from, to: target.to, insert: '' }] : []), { from: line.to, insert: '\n\n' + text + tail }]);
    view.dispatch({
      changes,
      // after the block, before its trailing line break
      selection: { anchor: changes.mapPos(line.to, 1) - tail.length }, scrollIntoView: true, userEvent: 'input',
    });
  }
  view.focus();
  return true;
}

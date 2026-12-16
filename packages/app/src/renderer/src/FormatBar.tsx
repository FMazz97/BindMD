// Formatting toolbar above the editor: bold, italic, strikethrough, code, code block (language menu), case (menu); quote,
// alert (kind menu, in the colors of the preview), table (menu: new table, column alignment), image, details; lists and
// task lists; indentation, automatic formatting of the document.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { EditorView } from '@codemirror/view';
import { indentLess, indentMore } from '@codemirror/commands';
import { nameNext } from './editor/undoNames';
import { ALIGN_MARKS, alignColumn, columnAt, insertTable, type ColumnAlign } from './editor/tables';
import {
  ALERTS, changeCase, insertAlert, insertCodeBlock, insertDetails, toggleInline, toggleList, toggleQuote, type AlertKind, type CaseMode,
} from './editor/formatting';
import { useT } from './i18n';
import { useMissingKeys } from './keyboard';
import type { LintMarkers } from './editor/lint';
import type { TextKey } from '../../shared/i18n';

/** Languages of the code block menu: names understood by Pandoc's highlighter ('text' = plain text) */
export const CODE_LANGUAGES = [
  'text', 'bash', 'powershell', 'bat', 'python', 'javascript', 'typescript', 'json', 'yaml', 'xml', 'html', 'css',
  'sql', 'c', 'cpp', 'cs', 'java', 'ini', 'diff', 'markdown',
];

const ALERT_KEYS: Record<AlertKind, TextKey> = {
  NOTE: 'alertNote', TIP: 'alertTip', IMPORTANT: 'alertImportant', WARNING: 'alertWarning', CAUTION: 'alertCaution',
};

const CASES: { mode: CaseMode; key: TextKey; sample: string }[] = [
  { mode: 'lower', key: 'caseLower', sample: 'abc' },
  { mode: 'upper', key: 'caseUpper', sample: 'ABC' },
  { mode: 'sentence', key: 'caseSentence', sample: 'Abc def' },
  { mode: 'title', key: 'caseTitle', sample: 'Abc Def' },
];

const svg = (d: ReactNode) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">{d}</svg>
);
const I = {
  bold: <span className="fmt-glyph" style={{ fontWeight: 700 }}>B</span>,
  italic: <span className="fmt-glyph" style={{ fontStyle: 'italic', fontFamily: 'Georgia, serif' }}>I</span>,
  strike: <span className="fmt-glyph" style={{ textDecoration: 'line-through' }}>S</span>,
  code: svg(<><path d="M5.5 4.5 2 8l3.5 3.5" /><path d="M10.5 4.5 14 8l-3.5 3.5" /></>),
  block: svg(<><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="1.5" /><path d="M5.5 6.5 4 8l1.5 1.5M10.5 6.5 12 8l-1.5 1.5" /></>),
  quote: svg(<><path d="M3 3v10" /><path d="M6 5.5h7M6 8h7M6 10.5h5" /></>),
  alert: svg(<><circle cx="8" cy="8" r="6.25" /><path d="M8 4.75v3.75" /><path d="M8 11h.01" /></>),
  bullet: svg(<><path d="M6 4h8M6 8h8M6 12h8" /><circle cx="2.75" cy="4" r=".6" fill="currentColor" /><circle cx="2.75" cy="8" r=".6" fill="currentColor" /><circle cx="2.75" cy="12" r=".6" fill="currentColor" /></>),
  ordered: svg(<><path d="M6.5 4h7.5M6.5 8h7.5M6.5 12h7.5" /><path d="M2 2.75h1v3M2 5.75h2" strokeWidth="1.1" /><path d="M2 9.5c0-.6.5-1 1-1s1 .4 1 .9c0 .9-2 1.3-2 2.6h2" strokeWidth="1.1" /></>),
  task: svg(<><rect x="1.75" y="2.75" width="4.5" height="4.5" rx="1" /><path d="m2.75 5 1 1 1.75-2" /><rect x="1.75" y="9" width="4.5" height="4.5" rx="1" /><path d="M8.5 5h5.5M8.5 11.25h5.5" /></>),
  table: svg(<><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="1.5" /><path d="M1.75 6.25h12.5M1.75 9.75h12.5M8 2.75v10.5" /></>),
  image: svg(<><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="1.5" /><circle cx="5.5" cy="6.25" r="1.1" /><path d="m2.5 12 3.75-3.5 2.5 2.25L11 8.5l3 3" /></>),
  details: svg(<><path d="m2.5 3.5 2 1.75-2 1.75" /><path d="M7 5.25h7M5 9.25h9M5 12.25h6" /></>),
  indent: svg(<><path d="M7 4h7M7 8h7M7 12h7" /><path d="m2 5.5 2.5 2.5L2 10.5" /></>),
  outdent: svg(<><path d="M7 4h7M7 8h7M7 12h7" /><path d="M4.5 5.5 2 8l2.5 2.5" /></>),
  format: svg(<><path d="M2 3.5h12M2 6.5h8M2 9.5h12M2 12.5h8" /><path d="m12.5 11 1.5 1.5-1.5 1.5" strokeWidth="1.2" /></>),
  case: <span className="fmt-glyph fmt-case">Aa</span>,
  caret: <svg width="8" height="8" viewBox="0 0 8 8"><path d="M1 2.5 4 5.5 7 2.5" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>,
};

/** Button with a drop-down list under it. */
function Menu({ icon, title, children }: { icon: ReactNode; title: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('mousedown', away);
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('mousedown', away); window.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div className="fmt-menu" ref={ref}>
      <button className={`btn icon small${open ? ' pressed' : ''}`} title={title} onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen(!open)}>
        {icon}{I.caret}
      </button>
      {open && <div className="fmt-list" role="menu">{children(() => setOpen(false))}</div>}
    </div>
  );
}

interface Props {
  view: () => EditorView | null;
  onFormat: () => void;
  /** "Image" button: opens the image dialog */
  onImage: () => void;
  /** START/STOP_no_lint markers of the project (HTML blocks are written between them, MD033 off) */
  markers: () => LintMarkers;
  /** Smallest width of the bar: the first row of buttons (up to "Details") at their smallest */
  onMinWidth?: (px: number) => void;
  /** Button at the left end, before Bold: the arrow that hides the editor (null while a side is hidden) */
  lead?: ReactNode;
}

/** Padding of the bar (styles.css) and room of the arrow that hides the editor: 20 px wide (.pane-arrow), 2 px before
 *  Bold, against the left edge (it takes back the 6 px of padding, .fmt-lead) */
const PAD = 6;
const LEAD_PX = 20 + 2 - PAD;

const ALIGNS: { align: ColumnAlign; key: TextKey }[] = [
  { align: 'none', key: 'alignNone' }, { align: 'left', key: 'alignLeft' }, { align: 'center', key: 'alignCenter' }, { align: 'right', key: 'alignRight' },
];

/** How the bar is laid out: one row; the indentation group and "Format" on a second row; the lists too */
type Rows = 'one' | 'tail' | 'lists';

// Layout: the arrow that hides the editor, then the first row (inline marks and code, quote/alert, table, image,
// details), which never breaks; then the lists, then the indentation group and "Format". All buttons are as wide as
// the ones with a menu. When the bar does not fit in one row, the indentation group and "Format" go to a second row;
// narrower still, the lists go there too, before them. The second row starts under Bold (not under the arrow); the
// separator that would start it is hidden.
export function FormatBar({ view, onFormat, onImage, markers, onMinWidth, lead }: Props) {
  const t = useT();
  // keyboards without ~ or ` (Italian): the tips also give the Alt code
  const missing = useMissingKeys();
  const bar = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLDivElement>(null);
  const lists = useRef<HTMLDivElement>(null);
  const tail = useRef<HTMLDivElement>(null);
  const [rows, setRows] = useState<Rows>('one');
  const minWidth = useRef(onMinWidth);
  minWidth.current = onMinWidth;
  const leadBox = useRef<HTMLSpanElement>(null);
  /** Width of the arrow with its gap (0 without it): the second row starts after it, under Bold */
  const leadWidth = () => {
    const l = leadBox.current;
    return l && l.offsetWidth ? l.offsetWidth + parseFloat(getComputedStyle(l).marginLeft || '0') + parseFloat(getComputedStyle(bar.current!).columnGap || '0') : 0;
  };
  const [indent, setIndent] = useState(0);
  const checkRef = useRef<() => void>(() => {});
  useLayoutEffect(() => {
    const b = bar.current, m = main.current, ls = lists.current, tl = tail.current;
    if (!b || !m || !ls || !tl) return;
    const cs = getComputedStyle(b);
    // Smallest width of the editor, measured while the bar is shown: hidden (editor folded away when the bar appears,
    // on opening a file) everything measures 0 and the editor could then be dragged down to nothing. It always keeps
    // the room of the arrow, so its width does not jump when the arrow hides.
    let lastMin = 0;
    const measureMin = () => {
      if (!b.clientWidth) return;
      m.style.width = 'min-content';
      const min = Math.ceil(m.getBoundingClientRect().width + parseFloat(cs.paddingLeft) + PAD + LEAD_PX + parseFloat(cs.borderRightWidth)) + 1;
      m.style.width = '';
      if (min !== lastMin) { lastMin = min; minWidth.current?.(min); }
    };
    // the parts at their natural width (measured, so the choice does not depend on itself) (flex: none, else the
    // second row's flex-basis 100% would count; the separator hidden at the start of the second row counts too)
    const natural = (el: HTMLElement) => {
      const css = el.style.cssText;
      const sep = el !== m ? (el.firstElementChild as HTMLElement) : null;
      const sepCss = sep?.style.cssText ?? '';
      el.style.flex = 'none';
      el.style.width = 'max-content';
      if (sep) sep.style.display = 'block';
      const px = el.getBoundingClientRect().width;
      el.style.cssText = css;
      if (sep) sep.style.cssText = sepCss;
      return px;
    };
    const check = () => {
      measureMin();
      const lw = leadWidth();
      const room = b.clientWidth - parseFloat(cs.paddingLeft) - PAD - lw;
      setIndent(lw);
      const mw = natural(m), lsw = natural(ls), tw = natural(tl);
      setRows(mw + lsw + tw + 2 <= room ? 'one' : mw + lsw + 1 <= room ? 'tail' : 'lists');
    };
    checkRef.current = check;
    const ro = new ResizeObserver(check);
    ro.observe(b);
    check();
    return () => ro.disconnect();
  }, []);
  useLayoutEffect(() => checkRef.current(), [!!lead]);
  // the editor keeps its selection: buttons never take the focus
  // each command names its edit, for the menus of Undo / Redo
  const run = (name: TextKey, f: (v: EditorView) => boolean) => { const v = view(); if (v) { nameNext(v, name); f(v); } };
  const B = ({ icon, title, name, act }: { icon: ReactNode; title: string; name: TextKey; act: (v: EditorView) => boolean }) => (
    <button className="btn icon small" title={title} onMouseDown={(e) => e.preventDefault()} onClick={() => run(name, act)}>{icon}</button>
  );
  return (
    <div className={`format-bar${rows !== 'one' ? ' two-rows' : ''}${rows === 'lists' ? ' wrap-lists' : ''}`} ref={bar}
      style={{ ['--fmt-indent' as string]: `${indent}px` }}>
      {lead && <span className="fmt-lead" ref={leadBox}>{lead}</span>}
      <div className="fmt-main" ref={main}>
      <B icon={I.bold} title={t('fmtBold')} name="actBold" act={(v) => toggleInline(v, '**')} />
      <B icon={I.italic} title={t('fmtItalic')} name="actItalic" act={(v) => toggleInline(v, '_')} />
      <B icon={I.strike} title={missing.tilde ? `${t('fmtStrike')} ${t('fmtStrikeAlt')}` : t('fmtStrike')} name="actStrike" act={(v) => toggleInline(v, '~~')} />
      <B icon={I.code} title={missing.backtick ? `${t('fmtCode')} ${t('fmtCodeAlt')}` : t('fmtCode')} name="actCode" act={(v) => toggleInline(v, '`')} />
      <Menu icon={I.block} title={t('fmtCodeBlock')}>
        {(close) => CODE_LANGUAGES.map((lang) => (
          <button key={lang} className="fmt-item" onMouseDown={(e) => e.preventDefault()} onClick={() => { close(); run('actCodeBlock', (v) => insertCodeBlock(v, lang)); }}>
            {lang === 'text' ? t('codePlain') : lang}<span className="fmt-alert-code">{lang}</span>
          </button>
        ))}
      </Menu>
      <Menu icon={I.case} title={t('fmtCase')}>
        {(close) => CASES.map((c) => (
          <button key={c.mode} className="fmt-item" onMouseDown={(e) => e.preventDefault()} onClick={() => { close(); run('actCase', (v) => changeCase(v, c.mode)); }}>
            {t(c.key)}<span className="fmt-alert-code">{c.sample}</span>
          </button>
        ))}
      </Menu>
      <span className="fmt-sep" />
      <Menu icon={I.quote} title={t('fmtQuoteAlert')}>
        {(close) => [
          <button key="quote" className="fmt-item" onMouseDown={(e) => e.preventDefault()} onClick={() => { close(); run('actQuote', toggleQuote); }}>
            <span className="fmt-alert-bar" />{t('fmtQuote')}<span className="fmt-alert-code">&gt;</span>
          </button>,
          ...ALERTS.map((kind) => (
          <button key={kind} className={`fmt-item alert-${kind.toLowerCase()}`} onMouseDown={(e) => e.preventDefault()}
            onClick={() => { close(); run('actAlert', (v) => insertAlert(v, kind)); }}>
            <span className="fmt-alert-bar" />{t(ALERT_KEYS[kind])}<span className="fmt-alert-code">[!{kind}]</span>
          </button>
          )),
        ]}
      </Menu>
      <Menu icon={I.table} title={t('fmtTable')}>
        {(close) => {
          // the alignments act on the column of the cursor: only inside a table
          const v = view();
          const inTable = !!v && !!columnAt(v.state);
          return [
            <button key="new" className="fmt-item" onMouseDown={(e) => e.preventDefault()} onClick={() => { close(); run('actTable', (w) => insertTable(w)); }}>
              {t('fmtTableNew')}
            </button>,
            <div key="sep" className="fmt-item-sep" />,
            ...ALIGNS.map(({ align, key }) => (
              <button key={align} className="fmt-item" disabled={!inTable} title={inTable ? undefined : t('alignOutside')}
                onMouseDown={(e) => e.preventDefault()} onClick={() => { close(); run('actAlign', (w) => alignColumn(w, align)); }}>
                {t(key)}<span className="fmt-alert-code">{ALIGN_MARKS[align]}</span>
              </button>
            )),
          ];
        }}
      </Menu>
      <button className="btn icon small" title={t('fmtImage')} onMouseDown={(e) => e.preventDefault()} onClick={onImage}>{I.image}</button>
      <B icon={I.details} title={t('fmtDetails')} name="actDetails" act={(v) => insertDetails(v, t('detailsTitle'), t('detailsBody'), markers())} />
      </div>
      <span className="fmt-break" />
      <div className="fmt-lists" ref={lists}>
        <span className="fmt-sep" />
        <B icon={I.bullet} title={t('fmtBullet')} name="actList" act={(v) => toggleList(v, 'bullet')} />
        <B icon={I.ordered} title={t('fmtOrdered')} name="actList" act={(v) => toggleList(v, 'ordered')} />
        <Menu icon={I.task} title={t('fmtTask')}>
          {(close) => ([['task', 'fmtTaskBullet', '- [ ]'], ['orderedTask', 'fmtTaskOrdered', '1. [ ]']] as const).map(([kind, key, code]) => (
            <button key={kind} className="fmt-item" onMouseDown={(e) => e.preventDefault()} onClick={() => { close(); run('actList', (v) => toggleList(v, kind)); }}>
              {t(key)}<span className="fmt-alert-code">{code}</span>
            </button>
          ))}
        </Menu>
      </div>
      <div className="fmt-tail" ref={tail}>
        <span className="fmt-sep" />
        <B icon={I.outdent} title={t('fmtOutdent')} name="actOutdent" act={(v) => indentLess(v)} />
        <B icon={I.indent} title={t('fmtIndent')} name="actIndent" act={(v) => indentMore(v)} />
        <span className="spacer" />
        <button className="btn small fmt-format" title={t('fmtDocumentTip')} onMouseDown={(e) => e.preventDefault()} onClick={onFormat}>
          {I.format}<span>{t('fmtDocument')}</span>
        </button>
      </div>
    </div>
  );
}

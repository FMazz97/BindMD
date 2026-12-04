// Formatting toolbar above the editor: bold, italic, code, code block (language menu), quote, alert (kind menu, in the
// colors of the preview), lists and task lists, automatic formatting of the document.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { EditorView } from '@codemirror/view';
import {
  ALERTS, insertAlert, insertCodeBlock, toggleInline, toggleList, toggleQuote, type AlertKind,
} from './editor/formatting';
import { useT } from './i18n';
import type { TextKey } from '../../shared/i18n';

/** Languages of the code block menu: names understood by Pandoc's highlighter ('text' = plain text) */
export const CODE_LANGUAGES = [
  'text', 'bash', 'powershell', 'bat', 'python', 'javascript', 'typescript', 'json', 'yaml', 'xml', 'html', 'css',
  'sql', 'c', 'cpp', 'cs', 'java', 'ini', 'diff', 'markdown',
];

const ALERT_KEYS: Record<AlertKind, TextKey> = {
  NOTE: 'alertNote', TIP: 'alertTip', IMPORTANT: 'alertImportant', WARNING: 'alertWarning', CAUTION: 'alertCaution',
};

const svg = (d: ReactNode) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">{d}</svg>
);
const I = {
  bold: <span className="fmt-glyph" style={{ fontWeight: 700 }}>B</span>,
  italic: <span className="fmt-glyph" style={{ fontStyle: 'italic', fontFamily: 'Georgia, serif' }}>I</span>,
  code: svg(<><path d="M5.5 4.5 2 8l3.5 3.5" /><path d="M10.5 4.5 14 8l-3.5 3.5" /></>),
  block: svg(<><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="1.5" /><path d="M5.5 6.5 4 8l1.5 1.5M10.5 6.5 12 8l-1.5 1.5" /></>),
  quote: svg(<><path d="M3 3v10" /><path d="M6 5.5h7M6 8h7M6 10.5h5" /></>),
  alert: svg(<><circle cx="8" cy="8" r="6.25" /><path d="M8 4.75v3.75" /><path d="M8 11h.01" /></>),
  bullet: svg(<><path d="M6 4h8M6 8h8M6 12h8" /><circle cx="2.75" cy="4" r=".6" fill="currentColor" /><circle cx="2.75" cy="8" r=".6" fill="currentColor" /><circle cx="2.75" cy="12" r=".6" fill="currentColor" /></>),
  ordered: svg(<><path d="M6.5 4h7.5M6.5 8h7.5M6.5 12h7.5" /><path d="M2 2.75h1v3M2 5.75h2" strokeWidth="1.1" /><path d="M2 9.5c0-.6.5-1 1-1s1 .4 1 .9c0 .9-2 1.3-2 2.6h2" strokeWidth="1.1" /></>),
  task: svg(<><rect x="1.75" y="2.75" width="4.5" height="4.5" rx="1" /><path d="m2.75 5 1 1 1.75-2" /><rect x="1.75" y="9" width="4.5" height="4.5" rx="1" /><path d="M8.5 5h5.5M8.5 11.25h5.5" /></>),
  format: svg(<><path d="M2 3.5h12M2 6.5h8M2 9.5h12M2 12.5h8" /><path d="m12.5 11 1.5 1.5-1.5 1.5" strokeWidth="1.2" /></>),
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
}

export function FormatBar({ view, onFormat }: Props) {
  const t = useT();
  // the editor keeps its selection: buttons never take the focus
  const run = (f: (v: EditorView) => boolean) => { const v = view(); if (v) f(v); };
  const B = ({ icon, title, act }: { icon: ReactNode; title: string; act: (v: EditorView) => boolean }) => (
    <button className="btn icon small" title={title} onMouseDown={(e) => e.preventDefault()} onClick={() => run(act)}>{icon}</button>
  );
  return (
    <div className="format-bar">
      <B icon={I.bold} title={t('fmtBold')} act={(v) => toggleInline(v, '**')} />
      <B icon={I.italic} title={t('fmtItalic')} act={(v) => toggleInline(v, '_')} />
      <B icon={I.code} title={t('fmtCode')} act={(v) => toggleInline(v, '`')} />
      <Menu icon={I.block} title={t('fmtCodeBlock')}>
        {(close) => CODE_LANGUAGES.map((lang) => (
          <button key={lang} className="fmt-item" onMouseDown={(e) => e.preventDefault()} onClick={() => { close(); run((v) => insertCodeBlock(v, lang)); }}>
            {lang === 'text' ? t('codePlain') : lang}<span className="fmt-alert-code">{lang}</span>
          </button>
        ))}
      </Menu>
      <span className="fmt-sep" />
      <Menu icon={I.quote} title={t('fmtQuoteAlert')}>
        {(close) => [
          <button key="quote" className="fmt-item" onMouseDown={(e) => e.preventDefault()} onClick={() => { close(); run(toggleQuote); }}>
            <span className="fmt-alert-bar" />{t('fmtQuote')}<span className="fmt-alert-code">&gt;</span>
          </button>,
          ...ALERTS.map((kind) => (
          <button key={kind} className={`fmt-item alert-${kind.toLowerCase()}`} onMouseDown={(e) => e.preventDefault()}
            onClick={() => { close(); run((v) => insertAlert(v, kind)); }}>
            <span className="fmt-alert-bar" />{t(ALERT_KEYS[kind])}<span className="fmt-alert-code">[!{kind}]</span>
          </button>
          )),
        ]}
      </Menu>
      <span className="fmt-sep" />
      <B icon={I.bullet} title={t('fmtBullet')} act={(v) => toggleList(v, 'bullet')} />
      <B icon={I.ordered} title={t('fmtOrdered')} act={(v) => toggleList(v, 'ordered')} />
      <B icon={I.task} title={t('fmtTask')} act={(v) => toggleList(v, 'task')} />
      <span className="spacer" />
      <button className="btn small" title={t('fmtDocumentTip')} onMouseDown={(e) => e.preventDefault()} onClick={onFormat}>
        {I.format}<span>{t('fmtDocument')}</span>
      </button>
    </div>
  );
}

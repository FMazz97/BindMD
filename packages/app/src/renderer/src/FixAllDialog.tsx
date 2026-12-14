// "Fix all" of the warnings panel: the kinds of warning that can be fixed by themselves, found in the files of the
// project, each with how many there are and where. The kinds chosen are fixed in every file (main process, lint:fixAll).
import { useMemo, useState } from 'react';
import { ruleDescription, warningText } from '../../shared/warnings';
import type { Language, WarningInfo } from '../../shared/types';
import { useT } from './i18n';
import { IconClose } from './icons';
import { useRestoreFocus } from './restoreFocus';

/** Rules whose fix changes words, links or code spans: chosen by hand, not by default */
const CONTENT_RULES = new Set(['MD026', 'MD038', 'MD044', 'MD051', 'MD053']);

interface Kind {
  key: string;
  rule?: string;
  text: string;
  count: number;
  /** File -> warnings of this kind in it */
  files: Map<string, number>;
}

interface Props {
  warnings: WarningInfo[];
  lang: Language;
  busy: boolean;
  onFix: (files: string[], kinds: string[]) => void;
  onClose: () => void;
}

export function FixAllDialog({ warnings, lang, busy, onFix, onClose }: Props) {
  useRestoreFocus();
  const t = useT();
  const kinds = useMemo(() => {
    const map = new Map<string, Kind>();
    for (const w of warnings) {
      if (!w.fix || !w.file) continue;
      const key = w.rule ?? w.code ?? '';
      let k = map.get(key);
      if (!k) {
        k = { key, rule: w.rule, text: w.rule ? ruleDescription(lang, w.rule) : warningText(lang, w), count: 0, files: new Map() };
        map.set(key, k);
      }
      k.count++;
      k.files.set(w.file, (k.files.get(w.file) ?? 0) + 1);
    }
    return [...map.values()].sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
  }, [warnings, lang]);
  const [chosen, setChosen] = useState(() => new Set(kinds.filter((k) => !CONTENT_RULES.has(k.key)).map((k) => k.key)));
  const toggle = (key: string, on: boolean) => setChosen((s) => { const n = new Set(s); if (on) n.add(key); else n.delete(key); return n; });
  const picked = kinds.filter((k) => chosen.has(k.key));
  const files = [...new Set(picked.flatMap((k) => [...k.files.keys()]))];
  const total = picked.reduce((n, k) => n + k.count, 0);

  return (
    <div className="backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="dialog fix-all" role="dialog" aria-label={t('fixAllTitle')}>
        <div className="dialog-head">
          {t('fixAllTitle')}
          <span className="spacer" />
          <button className="btn icon small" title={t('dismiss')} aria-label={t('dismiss')} onClick={onClose} disabled={busy}><IconClose /></button>
        </div>
        <div className="dialog-body">
          <div className="hint">{t('fixAllHint')}</div>
          <div className="fix-kinds">
            {kinds.map((k) => (
              <label key={k.key} className="fix-kind check">
                <input type="checkbox" checked={chosen.has(k.key)} onChange={(e) => toggle(k.key, e.target.checked)} />
                <div>
                  <div className="fix-title">
                    {k.rule && <span className="code">{k.rule}</span>}
                    <span>{k.text}</span>
                    {CONTENT_RULES.has(k.key) && <span className="fix-content" title={t('fixAllContentTip')}>{t('fixAllContent')}</span>}
                    <span className="fix-count">{t('fixAllCount', k.count, k.files.size)}</span>
                  </div>
                  <div className="fix-files">
                    {[...k.files].map(([f, n]) => <span key={f}>{f}{n > 1 ? ` (${n})` : ''}</span>)}
                  </div>
                </div>
              </label>
            ))}
          </div>
        </div>
        <div className="dialog-actions">
          <span className="hint fix-total">{t('fixAllTotal', total, files.length)}</span>
          <button className="btn" onClick={onClose} disabled={busy}>{t('cancel')}</button>
          <button className="btn primary" disabled={!picked.length || busy} onClick={() => onFix(files, picked.map((k) => k.key))}>{t('fixAllApply')}</button>
        </div>
      </div>
    </div>
  );
}

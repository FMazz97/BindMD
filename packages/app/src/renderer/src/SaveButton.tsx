// "Save" button of the toolbar, with a menu beside it like Undo: the files of the current project, then all the open
// files. Moving down the menu highlights the item under the mouse and the ones above it, which go with it (all the
// files include the project's); a click saves them all.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useT } from './i18n';

export interface SaveGroup {
  label: string;
  /** Files with unsaved changes in this group */
  keys: string[];
}

interface Props {
  icon: ReactNode;
  label: string;
  title: string;
  /** Save of the active file */
  disabled: boolean;
  /** Some open file has unsaved changes */
  anyDirty: boolean;
  /** Groups of files, read when the menu opens */
  groups: () => SaveGroup[];
  onSave: () => void;
  onSaveKeys: (keys: string[]) => void;
}

const caret = <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true"><path d="M1 2.5 4 5.5 7 2.5" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>;

export function SaveButton({ icon, label, title, disabled, anyDirty, groups, onSave, onSaveKeys }: Props) {
  const t = useT();
  const [list, setList] = useState<SaveGroup[] | null>(null);
  const [hover, setHover] = useState(-1);
  const box = useRef<HTMLSpanElement>(null);
  const close = () => { setList(null); setHover(-1); };
  useEffect(() => {
    if (!list) return;
    const down = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) close(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('mousedown', down, true);
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('mousedown', down, true); window.removeEventListener('keydown', key, true); };
  }, [list]);
  useEffect(() => { if (!anyDirty) close(); }, [anyDirty]);
  /** Files of the items up to i */
  const upTo = (i: number) => [...new Set((list ?? []).slice(0, i + 1).flatMap((g) => g.keys))];
  const count = hover >= 0 ? upTo(hover).length : 0;
  const foot = hover < 0 ? t('saveList') : count === 1 ? t('saveOneFile') : t('saveFiles', count);
  // the buttons never take the focus: the editor keeps its cursor
  return (
    <span className="hist" ref={box}>
      <button className="btn hist-main" disabled={disabled} title={title} onMouseDown={(e) => e.preventDefault()}
        onClick={() => { close(); onSave(); }}>{icon}{label}</button>
      <button className={`btn icon hist-caret${list ? ' pressed' : ''}`} disabled={!anyDirty} title={t('saveList')}
        aria-haspopup="menu" aria-expanded={!!list} onMouseDown={(e) => e.preventDefault()}
        onClick={() => (list ? close() : setList(groups()))}>{caret}</button>
      {list && list.length > 0 && (
        <div className="hist-list" role="menu" onMouseLeave={() => setHover(-1)}>
          <div className="hist-items">
            {list.map((g, i) => (
              <button key={i} role="menuitem" className={`hist-item save-item${i <= hover ? ' in' : ''}`} onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setHover(i)} onClick={() => { const keys = upTo(i); close(); if (keys.length) onSaveKeys(keys); }}>
                <span className="save-label">{g.label}</span>
                <span className="save-count">{g.keys.length ? (g.keys.length === 1 ? t('oneFile') : t('nFiles', g.keys.length)) : t('noChanges')}</span>
              </button>
            ))}
          </div>
          <div className="hist-foot">{foot}</div>
        </div>
      )}
    </span>
  );
}

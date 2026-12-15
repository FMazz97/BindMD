// Undo / Redo button of the toolbar, with a menu of the steps (the next one first). Moving down the menu highlights
// the step under the mouse and all the ones above it, which go with it; a click undoes (or redoes) them all.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { StepName } from './editor/undoNames';
import { useT } from './i18n';

interface Props {
  kind: 'undo' | 'redo';
  icon: ReactNode;
  title: string;
  disabled: boolean;
  /** Steps of the open file, read when the menu opens */
  steps: () => StepName[];
  run: (steps: number) => void;
}

const caret = <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true"><path d="M1 2.5 4 5.5 7 2.5" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>;

export function HistoryButton({ kind, icon, title, disabled, steps, run }: Props) {
  const t = useT();
  const [list, setList] = useState<StepName[] | null>(null);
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
  useEffect(() => { if (disabled) close(); }, [disabled]);
  const name = (s: StepName) => (s.text ? `${t(s.key)} “${s.text}”` : t(s.key));
  const foot = hover < 0 ? t(kind === 'undo' ? 'undoList' : 'redoList')
    : hover === 0 ? t(kind === 'undo' ? 'undoStep' : 'redoStep') : t(kind === 'undo' ? 'undoSteps' : 'redoSteps', hover + 1);
  // the buttons never take the focus: the editor keeps its cursor
  return (
    <span className="hist" ref={box}>
      <button className="btn icon hist-main" disabled={disabled} title={title} onMouseDown={(e) => e.preventDefault()}
        onClick={() => { close(); run(1); }}>{icon}</button>
      <button className={`btn icon hist-caret${list ? ' pressed' : ''}`} disabled={disabled} title={t(kind === 'undo' ? 'undoList' : 'redoList')}
        aria-haspopup="menu" aria-expanded={!!list} onMouseDown={(e) => e.preventDefault()}
        onClick={() => (list ? close() : setList(steps()))}>{caret}</button>
      {list && list.length > 0 && (
        <div className="hist-list" role="menu" onMouseLeave={() => setHover(-1)}>
          <div className="hist-items">
            {list.map((s, i) => (
              <button key={i} role="menuitem" className={`hist-item${i <= hover ? ' in' : ''}`} onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setHover(i)} onClick={() => { close(); run(i + 1); }}>{name(s)}</button>
            ))}
          </div>
          <div className="hist-foot">{foot}</div>
        </div>
      )}
    </span>
  );
}

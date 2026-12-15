// "Open file" / "Open folder" button of the toolbar, with a menu of the recent files (or folders) of the same kind
// beside it, like the Undo button. The main part opens the system dialog; a menu item opens that file or folder.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { RecentItem } from '../../shared/types';
import { IconClose } from './icons';
import { useT } from './i18n';

interface Props {
  kind: 'file' | 'folder';
  icon: ReactNode;
  label: string;
  title: string;
  recent: RecentItem[];
  onOpen: () => void;
  onOpenRecent: (path: string) => void;
  onRemove: (path: string) => void;
}

const caret = <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true"><path d="M1 2.5 4 5.5 7 2.5" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>;

export function RecentButton({ kind, icon, label, title, recent, onOpen, onOpenRecent, onRemove }: Props) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const items = recent.filter((r) => r.kind === kind);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('mousedown', down, true);
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('mousedown', down, true); window.removeEventListener('keydown', key, true); };
  }, [open]);
  useEffect(() => { if (items.length === 0) setOpen(false); }, [items.length]);
  return (
    <span className="hist" ref={box}>
      <button className="btn hist-main" title={title} onClick={() => { setOpen(false); onOpen(); }}>{icon}{label}</button>
      <button className={`btn icon hist-caret${open ? ' pressed' : ''}`} disabled={items.length === 0}
        title={t(kind === 'file' ? 'recentFiles' : 'recentFolders')} aria-haspopup="menu" aria-expanded={open}
        onClick={() => setOpen((o) => !o)}>{caret}</button>
      {open && items.length > 0 && (
        <div className="hist-list recent-list" role="menu">
          <div className="hist-items">
            {items.map((r) => (
              <div key={r.path} className="recent-item" role="menuitem" title={r.path}
                onClick={() => { setOpen(false); onOpenRecent(r.path); }}>
                <div className="r-text">
                  <div className="r-title">{r.title}</div>
                  <div className="r-path">{r.path}</div>
                </div>
                <button className="btn icon small r-remove" title={t('removeRecent')}
                  onClick={(e) => { e.stopPropagation(); onRemove(r.path); }}><IconClose /></button>
              </div>
            ))}
          </div>
        </div>
      )}
    </span>
  );
}

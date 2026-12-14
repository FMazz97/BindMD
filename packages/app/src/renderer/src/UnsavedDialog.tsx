// Unsaved changes before closing the window, a project, or making a PDF: the modified files grouped by project and
// folder, each with a check box (all chosen at first). "Save" saves the chosen ones, "Don't save" none.
import { useMemo, useState } from 'react';
import { useT } from './i18n';
import { IconClose, IconFolder, IconMarkdown } from './icons';
import { useRestoreFocus } from './restoreFocus';

export interface UnsavedFile {
  key: string;
  /** Title of its project (or single file) */
  project: string;
  /** Path from the root of the project */
  rel: string;
}

/** What was chosen: the files to save (maybe none, "Don't save"), or null to cancel */
export type UnsavedAnswer = string[] | null;

interface Props {
  files: UnsavedFile[];
  onAnswer: (a: UnsavedAnswer) => void;
}

export function UnsavedDialog({ files, onAnswer }: Props) {
  useRestoreFocus();
  const t = useT();
  const [chosen, setChosen] = useState(() => new Set(files.map((f) => f.key)));
  // project -> folder -> files, in the order received
  const groups = useMemo(() => {
    const out = new Map<string, Map<string, UnsavedFile[]>>();
    for (const f of files) {
      const dirs = out.get(f.project) ?? new Map<string, UnsavedFile[]>();
      out.set(f.project, dirs);
      const dir = f.rel.includes('/') ? f.rel.slice(0, f.rel.lastIndexOf('/')) : '';
      dirs.set(dir, [...(dirs.get(dir) ?? []), f]);
    }
    return out;
  }, [files]);
  const setMany = (keys: string[], on: boolean) => setChosen((s) => {
    const n = new Set(s);
    for (const k of keys) { if (on) n.add(k); else n.delete(k); }
    return n;
  });
  const groupBox = (keys: string[]) => {
    const n = keys.filter((k) => chosen.has(k)).length;
    return (
      <input type="checkbox" checked={n === keys.length} ref={(el) => { if (el) el.indeterminate = n > 0 && n < keys.length; }}
        onChange={(e) => setMany(keys, e.target.checked)} />
    );
  };

  return (
    <div className="backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onAnswer(null); }}
      onKeyDown={(e) => { if (e.key === 'Escape') onAnswer(null); }}>
      <div className="dialog unsaved" role="dialog" aria-label={t('unsavedTitle')}>
        <div className="dialog-head">
          {t('unsavedTitle')}
          <span className="spacer" />
          <button className="btn icon small" title={t('cancel')} aria-label={t('cancel')} onClick={() => onAnswer(null)}><IconClose /></button>
        </div>
        <div className="dialog-body">
          <div className="hint">{t('unsavedListHint')}</div>
          <div className="unsaved-list">
            {[...groups].map(([project, dirs]) => {
              const keys = [...dirs.values()].flat().map((f) => f.key);
              return (
                <div key={project} className="unsaved-project">
                  <label className="check unsaved-head">{groupBox(keys)}<span>{project}</span></label>
                  {[...dirs].map(([dir, list]) => (
                    <div key={dir} className="unsaved-dir">
                      {dir && (
                        <label className="check unsaved-folder">{groupBox(list.map((f) => f.key))}<IconFolder /><span>{dir}</span></label>
                      )}
                      {list.map((f) => (
                        <label key={f.key} className={`check unsaved-file${dir ? ' nested' : ''}`}>
                          <input type="checkbox" checked={chosen.has(f.key)} onChange={(e) => setMany([f.key], e.target.checked)} />
                          <IconMarkdown /><span>{f.rel.split('/').pop()}</span>
                        </label>
                      ))}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
        <div className="dialog-actions">
          <span className="hint fix-total">{t('unsavedDetail')}</span>
          <button className="btn" onClick={() => onAnswer(null)}>{t('cancel')}</button>
          <button className="btn danger" onClick={() => onAnswer([])}>{t('unsavedDiscard')}</button>
          <button className="btn primary" autoFocus disabled={!chosen.size}
            onClick={() => onAnswer(files.map((f) => f.key).filter((k) => chosen.has(k)))}>{t('unsavedSaveChosen')}</button>
        </div>
      </div>
    </div>
  );
}

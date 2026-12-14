// Small dialog asking for a name (new file, new folder, rename).
import { useEffect, useRef, useState } from 'react';
import { useT } from './i18n';
import { useRestoreFocus } from './restoreFocus';

export interface PromptRequest {
  title: string;
  initial: string;
  /** Part of the initial text to select (for example the name without ".md") */
  selectTo?: number;
  /** Returns an error message to show, or null when done */
  submit: (value: string) => Promise<string | null>;
}

export function PromptDialog({ req, onClose }: { req: PromptRequest; onClose: () => void }) {
  useRestoreFocus();
  const t = useT();
  const [value, setValue] = useState(req.initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
    input.current?.setSelectionRange(0, req.selectTo ?? req.initial.length);
  }, [req]);

  const ok = async () => {
    if (!value.trim() || busy) return;
    setBusy(true);
    const err = await req.submit(value.trim());
    setBusy(false);
    if (err) setError(err);
    else onClose();
  };

  return (
    <div className="backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dialog small" role="dialog" aria-label={req.title}>
        <div className="dialog-head">{req.title}</div>
        <div className="dialog-body">
          <input ref={input} className="text-input" value={value} spellCheck={false}
            onChange={(e) => { setValue(e.target.value); setError(null); }}
            onKeyDown={(e) => { if (e.key === 'Enter') void ok(); if (e.key === 'Escape') onClose(); }} />
          {error && <div className="input-error">{error}</div>}
        </div>
        <div className="dialog-actions">
          <button className="btn" onClick={onClose}>{t('cancel')}</button>
          <button className="btn primary" onClick={ok} disabled={!value.trim() || busy}>{t('ok')}</button>
        </div>
      </div>
    </div>
  );
}

// Question with buttons (unsaved changes, delete), drawn by the app so that it follows the theme: the Windows message
// box is always light.
import { useEffect, useRef } from 'react';
import { IconAlert } from './icons';
import { useRestoreFocus } from './restoreFocus';

export interface ConfirmButton {
  label: string;
  value: string;
  /** Default button (Enter): green */
  primary?: boolean;
  /** Button that deletes: red */
  danger?: boolean;
  /** Explanation shown with the mouse over the button */
  title?: string;
  /** Second line of a choice (its path) */
  sub?: string;
}

export interface ConfirmRequest {
  title: string;
  message: string;
  detail?: string;
  /** Names listed under the message (several files) */
  items?: string[];
  buttons: ConfirmButton[];
  /** Answers listed one below the other in the body (long names: projects to print); no warning icon */
  choices?: ConfirmButton[];
  /** Answer of Escape, of the close button and of a click outside */
  cancel: string;
}

export function ConfirmDialog({ req, onAnswer }: { req: ConfirmRequest; onAnswer: (value: string) => void }) {
  useRestoreFocus();
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); onAnswer(req.cancel); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [req, onAnswer]);

  const main = req.choices ? -1 : req.buttons.findIndex((b) => b.primary || b.danger);
  return (
    <div className="backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onAnswer(req.cancel); }}>
      <div className={`dialog small confirm${req.choices ? ' choosing' : ''}`} role="alertdialog" aria-label={req.title}>
        <div className="dialog-head">{req.title}</div>
        <div className="dialog-body">
          <div className="confirm-row">
            {!req.choices && <span className="confirm-icon"><IconAlert /></span>}
            <div>
              <div className="confirm-message">{req.message}</div>
              {req.items && <ul className="confirm-items">{req.items.map((n) => <li key={n}>{n}</li>)}</ul>}
              {req.detail && <div className="confirm-detail">{req.detail}</div>}
              {req.choices && (
                <div className="confirm-choices">
                  {req.choices.map((c, i) => (
                    <button key={c.value} ref={i === 0 ? first : undefined} className="confirm-choice" title={c.title ?? c.sub}
                      onClick={() => onAnswer(c.value)}>
                      <span className="cc-label">{c.label}</span>
                      {c.sub && <span className="cc-sub">{c.sub}</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="dialog-actions">
          {req.buttons.map((b, i) => (
            <button key={b.value} ref={!req.choices && i === Math.max(main, 0) ? first : undefined} title={b.title}
              className={`btn${b.primary ? ' primary' : ''}${b.danger ? ' danger' : ''}`} onClick={() => onAnswer(b.value)}>
              {b.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

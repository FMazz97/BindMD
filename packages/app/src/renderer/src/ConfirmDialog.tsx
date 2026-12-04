// Question with buttons (unsaved changes, delete), drawn by the app so that it follows the theme: the Windows message
// box is always light.
import { useEffect, useRef } from 'react';
import { IconAlert } from './icons';

export interface ConfirmButton {
  label: string;
  value: string;
  /** Default button (Enter): green */
  primary?: boolean;
  /** Button that deletes: red */
  danger?: boolean;
  /** Explanation shown with the mouse over the button */
  title?: string;
}

export interface ConfirmRequest {
  title: string;
  message: string;
  detail?: string;
  /** Names listed under the message (several files) */
  items?: string[];
  buttons: ConfirmButton[];
  /** Answer of Escape, of the close button and of a click outside */
  cancel: string;
}

export function ConfirmDialog({ req, onAnswer }: { req: ConfirmRequest; onAnswer: (value: string) => void }) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); onAnswer(req.cancel); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [req, onAnswer]);

  const main = req.buttons.findIndex((b) => b.primary || b.danger);
  return (
    <div className="backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onAnswer(req.cancel); }}>
      <div className="dialog small confirm" role="alertdialog" aria-label={req.title}>
        <div className="dialog-head">{req.title}</div>
        <div className="dialog-body">
          <div className="confirm-row">
            <span className="confirm-icon"><IconAlert /></span>
            <div>
              <div className="confirm-message">{req.message}</div>
              {req.items && <ul className="confirm-items">{req.items.map((n) => <li key={n}>{n}</li>)}</ul>}
              {req.detail && <div className="confirm-detail">{req.detail}</div>}
            </div>
          </div>
        </div>
        <div className="dialog-actions">
          {req.buttons.map((b, i) => (
            <button key={b.value} ref={i === Math.max(main, 0) ? first : undefined} title={b.title}
              className={`btn${b.primary ? ' primary' : ''}${b.danger ? ' danger' : ''}`} onClick={() => onAnswer(b.value)}>
              {b.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// Dialogs give the keyboard back to where it was when they close (the tree, the editor, ...): without this it stays on
// the page, and arrows, F2 or typing do nothing until a click.
import { useEffect, useState } from 'react';

/** Call at the top of a dialog: remembers the focused element when the dialog opens and focuses it again when it closes. */
export function useRestoreFocus(): void {
  // taken during the first render, before the dialog moves the focus into itself
  const [before] = useState(() => document.activeElement as HTMLElement | null);
  useEffect(() => () => {
    // only when nothing else took the keyboard meanwhile (an action of the dialog may focus the editor on purpose)
    requestAnimationFrame(() => {
      const now = document.activeElement;
      if (before && before !== document.body && before.isConnected && (!now || now === document.body)) before.focus();
    });
  }, [before]);
}

// Keys missing from the keyboard layout in use, for the Alt codes in the tips of the formatting bar.
import { useEffect, useState } from 'react';

export interface MissingKeys {
  /** no key writes ~ (Italian layout: Alt+126 on the numeric keypad) */
  tilde: boolean;
  /** no key writes ` (Italian layout: Alt+96) */
  backtick: boolean;
}

const NONE: MissingKeys = { tilde: false, backtick: false };

interface LayoutMap { values(): IterableIterator<string> }
interface KeyboardApi { getLayoutMap(): Promise<LayoutMap> }

/**
 * Reads the characters of the keys without modifiers (Chromium's Keyboard API). A layout with the ` key (US, UK) writes
 * ~ on the same key with Shift, so ~ counts as there too. Alt codes exist only on Windows; elsewhere, or without the
 * API, nothing is missing (no tip rather than a wrong one).
 */
async function readMissing(): Promise<MissingKeys> {
  const keyboard = (navigator as Navigator & { keyboard?: KeyboardApi }).keyboard;
  if (!keyboard?.getLayoutMap || !/Windows/.test(navigator.userAgent)) return NONE;
  try {
    const chars = new Set((await keyboard.getLayoutMap()).values());
    return { tilde: !chars.has('~') && !chars.has('`'), backtick: !chars.has('`') };
  } catch {
    return NONE;
  }
}

/** The missing keys, read again when the window gets the focus back (the layout may have been changed meanwhile) */
export function useMissingKeys(): MissingKeys {
  const [missing, setMissing] = useState<MissingKeys>(NONE);
  useEffect(() => {
    let live = true;
    const read = () => { void readMissing().then((m) => { if (live) setMissing((old) => (old.tilde === m.tilde && old.backtick === m.backtick ? old : m)); }); };
    read();
    window.addEventListener('focus', read);
    return () => { live = false; window.removeEventListener('focus', read); };
  }, []);
  return missing;
}

// Language of the interface: the one chosen in the settings, else the system's (Italian or English).
import { app } from 'electron';
import type { Language } from '../shared/types.js';
import { getSettings } from './settings.js';

export function systemLanguage(): Language {
  const langs = app.getPreferredSystemLanguages?.() ?? [app.getLocale()];
  for (const l of langs) {
    const code = l.slice(0, 2).toLowerCase();
    if (code === 'it' || code === 'en') return code;
  }
  return 'en';
}

export function uiLanguage(): Language {
  const s = getSettings().language;
  return s === 'system' ? systemLanguage() : s;
}

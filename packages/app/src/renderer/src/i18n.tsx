import { createContext, useContext } from 'react';
import { t as translate, type TextKey } from '../../shared/i18n';
import type { Language } from '../../shared/types';

export const LanguageContext = createContext<Language>('en');

/** Translation function for the current interface language. */
export function useT() {
  const lang = useContext(LanguageContext);
  return (key: TextKey, ...args: (string | number)[]) => translate(lang, key, ...args);
}

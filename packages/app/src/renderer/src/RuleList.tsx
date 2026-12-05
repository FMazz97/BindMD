// List of the markdownlint rules with a box each and the description in the interface language: page "Rules" of
// the app settings and page "Warnings" of the print panel (rules of the project).
import { useContext, type ReactNode } from 'react';
import { ruleDescription } from '../../shared/warnings';
import { LanguageContext } from './i18n';

interface Props {
  rules: string[];
  checked: (rule: string) => boolean;
  onToggle: (rule: string, on: boolean) => void;
  /** Something after the description (a tag) */
  tag?: (rule: string) => ReactNode;
  disabled?: boolean;
}

export function RuleList({ rules, checked, onToggle, tag, disabled }: Props) {
  const lang = useContext(LanguageContext);
  return (
    <div className={`rules${disabled ? ' disabled' : ''}`}>
      {rules.map((rule) => (
        <label key={rule} className="check rule">
          <input type="checkbox" checked={checked(rule)} disabled={disabled} onChange={(e) => onToggle(rule, e.target.checked)} />
          <span className="code">{rule}</span>
          <span>{ruleDescription(lang, rule)}</span>
          {tag?.(rule)}
        </label>
      ))}
    </div>
  );
}

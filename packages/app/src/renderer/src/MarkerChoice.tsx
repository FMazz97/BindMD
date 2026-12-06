// Which markers "Turn off" writes (and the HTML blocks of the format bar, around MD033): markdownlint's comments,
// BindMD's START/STOP_no_lint or, in a project, its own. Every form is always recognized in the text; this is only
// the one written. App settings (page Rules) and print panel (page Warnings).
import type { ReactNode } from 'react';
import { useT } from './i18n';

export type MarkerValue = '' | 'markdownlint' | 'bindmd' | 'custom';

interface Props {
  value: MarkerValue;
  onChange: (v: MarkerValue) => void;
  /** Project: "as in the app settings" first, with the style it means */
  inherit?: 'markdownlint' | 'bindmd';
  /** Project: its own markers, with the fields to write them (shown under the choice) */
  custom?: ReactNode;
}

export function MarkerChoice({ value, onChange, inherit, custom }: Props) {
  const t = useT();
  const names = { markdownlint: t('markersNative'), bindmd: t('markersBindmd') };
  const options: [MarkerValue, string, string | null][] = [
    ...(inherit ? [['', t('markersInherit', names[inherit]), null] as [MarkerValue, string, string | null]] : []),
    ['markdownlint', names.markdownlint, '<!-- markdownlint-disable MD033 -->  …  <!-- markdownlint-enable MD033 -->'],
    ['bindmd', names.bindmd, '<!--START_no_lint MD033-->  …  <!--STOP_no_lint MD033-->'],
    ...(custom ? [['custom', t('markersCustom'), null] as [MarkerValue, string, string | null]] : []),
  ];
  return (
    <div className="marker-choice" role="radiogroup">
      {options.map(([v, label, sample]) => (
        <label key={v} className="check">
          <input type="radio" checked={value === v} onChange={() => onChange(v)} />
          <span>{label}{sample && <code className="sample">{sample}</code>}</span>
        </label>
      ))}
      {custom && <fieldset className="custom" disabled={value !== 'custom'}>{custom}</fieldset>}
      <div className="hint">{t('markersHint')}</div>
    </div>
  );
}

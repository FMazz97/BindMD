// Application settings (saved in the user's profile, never in the project).
import { useEffect } from 'react';
import type { AppSettings, LanguageSetting, ThemeSetting } from '../../shared/types';
import { IconClose } from './icons';
import { useT } from './i18n';

interface Props {
  settings: AppSettings;
  version: string;
  onChange: (patch: Partial<AppSettings>) => void;
  onClose: () => void;
}

type Flag = 'autosave' | 'scrollSync' | 'previewCodeColors' | 'lint' | 'openPdfAfterExport' | 'autoUpdate';
const FLAGS: Flag[] = ['autosave', 'scrollSync', 'previewCodeColors', 'lint', 'openPdfAfterExport', 'autoUpdate'];

export function SettingsDialog({ settings, version, onChange, onClose }: Props) {
  const t = useT();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dialog" role="dialog" aria-label={t('settings')}>
        <div className="dialog-head">
          {t('settings')}<span className="spacer" />
          <button className="btn icon small" onClick={onClose} title={t('dismiss')}><IconClose /></button>
        </div>
        <div className="dialog-body">
          <label className="field">
            {t('language')}
            <select value={settings.language} onChange={(e) => onChange({ language: e.target.value as LanguageSetting })}>
              <option value="system">{t('system')}</option>
              <option value="it">Italiano</option>
              <option value="en">English</option>
            </select>
          </label>
          <label className="field">
            {t('theme')}
            <select value={settings.theme} onChange={(e) => onChange({ theme: e.target.value as ThemeSetting })}>
              <option value="system">{t('system')}</option>
              <option value="light">{t('light')}</option>
              <option value="dark">{t('dark')}</option>
            </select>
          </label>
          <label className="field">
            {t('editorFontSize')}
            <select value={settings.editorFontSize} onChange={(e) => onChange({ editorFontSize: Number(e.target.value) })}>
              {[10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24].map((n) => <option key={n} value={n}>{n} px</option>)}
            </select>
          </label>
          {FLAGS.map((k) => (
            <label key={k} className="check">
              <input type="checkbox" checked={settings[k]} onChange={(e) => onChange({ [k]: e.target.checked })} />
              {t(k)}
            </label>
          ))}
        </div>
        <div className="dialog-foot">BindMD · {t('version', version)}</div>
      </div>
    </div>
  );
}

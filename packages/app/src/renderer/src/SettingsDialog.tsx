// Application settings (saved in the user's profile, never in the project).
import { useEffect, useState } from 'react';
import { FONT_SIZES, type AppSettings, type LanguageSetting, type ThemeSetting } from '../../shared/types';
import { IconClose } from './icons';
import { useT } from './i18n';
import { RuleList } from './RuleList';
import { MarkerChoice } from './MarkerChoice';

interface Props {
  settings: AppSettings;
  version: string;
  platform: string;
  onChange: (patch: Partial<AppSettings>) => void;
  onClose: () => void;
}

type Flag = 'autosave' | 'scrollSync' | 'previewCodeColors' | 'lint' | 'linkCheck' | 'treeShowOtherFiles' | 'treeOpenOtherFolders' | 'openPdfAfterExport' | 'autoUpdate';
const FLAGS: Flag[] = ['autosave', 'scrollSync', 'previewCodeColors', 'lint', 'linkCheck', 'treeShowOtherFiles', 'treeOpenOtherFolders', 'openPdfAfterExport', 'autoUpdate'];

/** markdownlint rules on or off: the user's choices are kept only where they differ from the defaults. */
function LintRules({ settings, onChange }: Pick<Props, 'settings' | 'onChange'>) {
  const t = useT();
  const [defaults, setDefaults] = useState<Record<string, boolean> | null>(null);
  useEffect(() => { void window.bindmd.lintDefaults().then(setDefaults); }, []);
  if (!defaults) return null;
  const set = (rule: string, on: boolean) => {
    const next = { ...settings.lintRules };
    if (on === defaults[rule]) delete next[rule]; else next[rule] = on;
    onChange({ lintRules: next });
  };
  return (
    <>
      <div className="field top">
        <span>{t('markersTitle')}</span>
        <MarkerChoice value={settings.lintMarkerStyle} onChange={(v) => onChange({ lintMarkerStyle: v === 'bindmd' ? 'bindmd' : 'markdownlint' })} />
      </div>
      <div className="hint">{t('lintRulesHint')}</div>
      <RuleList rules={Object.keys(defaults)} checked={(rule) => settings.lintRules[rule] ?? defaults[rule]} onToggle={set} />
    </>
  );
}

export function SettingsDialog({ settings, version, platform, onChange, onClose }: Props) {
  const t = useT();
  const [page, setPage] = useState<'main' | 'rules'>('main');
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (page === 'rules') setPage('main'); else onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, page]);

  return (
    <div className="backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`dialog${page === 'rules' ? ' wide' : ''}`} role="dialog" aria-label={t('settings')}>
        <div className="dialog-head">
          {page === 'rules' && <button className="btn icon small back" onClick={() => setPage('main')} title={t('back')}>‹</button>}
          {page === 'rules' ? t('lintRulesTitle') : t('settings')}<span className="spacer" />
          <button className="btn icon small" onClick={onClose} title={t('dismiss')}><IconClose /></button>
        </div>
        {page === 'main' ? (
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
                {FONT_SIZES.map((n) => <option key={n} value={n}>{n} px</option>)}
              </select>
            </label>
            {FLAGS.map((k) => (
              <div key={k} className="check-row">
                <label className="check">
                  <input type="checkbox" checked={settings[k]} onChange={(e) => onChange({ [k]: e.target.checked })} />
                  {t(k)}
                </label>
                {k === 'lint' && (
                  <button className="btn small" disabled={!settings.lint} onClick={() => setPage('rules')}>{t('lintRules')}</button>
                )}
              </div>
            ))}
            {platform === 'win32' && (
              <>
                <div className="field top">
                  <span>{t('defaultApps')}</span>
                  <button className="btn small" onClick={() => void window.bindmd.openDefaultApps()}>{t('defaultAppsOpen')}</button>
                </div>
                <div className="hint">{t('defaultAppsHint')}</div>
              </>
            )}
          </div>
        ) : (
          <div className="dialog-body">
            <LintRules settings={settings} onChange={onChange} />
          </div>
        )}
        {page === 'rules' ? (
          <div className="dialog-actions">
            <button className="btn" disabled={!Object.keys(settings.lintRules).length} onClick={() => onChange({ lintRules: {} })}>{t('lintRulesReset')}</button>
          </div>
        ) : (
          <div className="dialog-foot">BindMD · {t('version', version)}</div>
        )}
      </div>
    </div>
  );
}

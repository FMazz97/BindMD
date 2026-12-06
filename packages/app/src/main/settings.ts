// Application preferences in <userData>/settings.json (%APPDATA%\BindMD on Windows).
import { app } from 'electron';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { DEFAULT_SETTINGS, MAX_RECENT, type AppSettings, type RecentItem } from '../shared/types.js';

const file = () => join(app.getPath('userData'), 'settings.json');

let current: AppSettings | null = null;
let saving: Promise<void> = Promise.resolve();

export function getSettings(): AppSettings {
  if (current) return current;
  let stored: Partial<AppSettings> = {};
  try {
    if (existsSync(file())) stored = JSON.parse(readFileSync(file(), 'utf8'));
  } catch { /* damaged file: start again from the defaults */ }
  current = { ...DEFAULT_SETTINGS };
  for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof AppSettings)[]) {
    if (k in stored && typeof stored[k] === typeof DEFAULT_SETTINGS[k]) (current as unknown as Record<string, unknown>)[k] = stored[k];
  }
  if (!Array.isArray(current.recent)) current.recent = [];
  if (!current.lintRules || Array.isArray(current.lintRules)) current.lintRules = {};
  if (current.lintMarkerStyle !== 'markdownlint' && current.lintMarkerStyle !== 'bindmd') current.lintMarkerStyle = 'markdownlint';
  if (typeof current.linkCheck !== 'boolean') current.linkCheck = true;
  if (typeof current.treeOpenOtherFolders !== 'boolean') current.treeOpenOtherFolders = false;
  if (typeof current.treeShowOtherFiles !== 'boolean') current.treeShowOtherFiles = true;
  return current;
}

export function setSettings(patch: Partial<AppSettings>): AppSettings {
  const next = { ...getSettings() };
  for (const k of Object.keys(patch) as (keyof AppSettings)[]) {
    if (k in DEFAULT_SETTINGS && typeof patch[k] === typeof DEFAULT_SETTINGS[k]) (next as unknown as Record<string, unknown>)[k] = patch[k];
  }
  current = next;
  // Write through a temporary file, one save at a time, so a crash never leaves half a file
  const data = JSON.stringify(next, null, 2);
  saving = saving.then(async () => {
    await mkdir(dirname(file()), { recursive: true });
    await writeFile(file() + '.tmp', data, 'utf8');
    await rename(file() + '.tmp', file());
  }).catch(() => {});
  return next;
}

export function addRecent(item: RecentItem): AppSettings {
  const key = (p: string) => (process.platform === 'win32' ? p.toLowerCase() : p);
  const recent = [item, ...getSettings().recent.filter((r) => key(r.path) !== key(item.path))].slice(0, MAX_RECENT);
  return setSettings({ recent });
}

export function removeRecent(path: string): AppSettings {
  return setSettings({ recent: getSettings().recent.filter((r) => r.path !== path) });
}

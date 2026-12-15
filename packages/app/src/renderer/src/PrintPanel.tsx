// Print panel: the print settings of the project on five pages (Document, Files, Page, Header and footer,
// Warnings). "Save settings" writes them into the configuration; "Print preview" and "Generate PDF…" use the values
// shown, saved or not. It is the only way to the PDF in the app.
import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { PrintSettings, WarningInfo, WorkspaceInfo } from '../../shared/types';
import type { TextKey } from '../../shared/i18n';
import { warningText } from '../../shared/warnings';
import { LanguageContext, useT } from './i18n';
import { RuleList } from './RuleList';
import { MarkerChoice, type MarkerValue } from './MarkerChoice';
import { IconClose } from './icons';
import { useRestoreFocus } from './restoreFocus';

export type PrintPage = 'document' | 'files' | 'page' | 'headerFooter' | 'warnings';
type Page = PrintPage;
const PAGES: [Page, TextKey][] = [
  ['document', 'ppDocument'], ['files', 'ppFiles'], ['page', 'ppPage'], ['headerFooter', 'ppHeaderFooter'], ['warnings', 'ppWarnings'],
];
const SIZES = ['A4', 'A3', 'A5', 'Letter', 'Legal'];
const SLOTS = ['left', 'center', 'right'] as const;
type Slot = (typeof SLOTS)[number];
const GLOB = /[*?[\]{}!]|\/$/;
const LANG_NAMES: Record<string, string> = { it: 'Italiano', en: 'English' };

const api = window.bindmd;

interface Props {
  ws: WorkspaceInfo;
  /** An export or a preview is running */
  busy: boolean;
  onSave: (values: PrintSettings) => Promise<boolean>;
  onPreview: (values: PrintSettings) => void;
  onGenerate: (values: PrintSettings) => void;
  /** Closes the panel (the caller asks first when there are unsaved changes) */
  onClose: (dirty: boolean) => void;
  /** Page shown first (the warnings panel opens "Warnings") */
  initialPage?: PrintPage;
  /** "Save settings" writes every setting (app setting, changed from the box next to the button) */
  saveAll: boolean;
  onSaveAll: (all: boolean) => void;
  /** Moves the configuration between bindmd.yaml and the block of the main file */
  onMove: (to: 'yaml' | 'block') => void;
}

// ---------- files: list in print order shown as a tree of folders ----------

/** Files of the "Files" page: every document, in the order shown, and the ticked ones. */
interface FileList { order: string[]; included: Set<string> }

function initialFiles(ws: WorkspaceInfo): FileList {
  const docs = ws.print.documents;
  const included = new Set(ws.files);
  // files listed by hand: their order first, then the others
  const order = ws.print.values.files.length ? [...ws.files, ...docs.filter((d) => !included.has(d))] : [...docs];
  return { order, included };
}

/** "files" and "exclude" for the list: default order = every file, the unticked ones excluded; else the list itself. */
function filesValues(list: FileList, docs: string[]): { files: string[]; exclude: string[] } {
  const chosen = list.order.filter((f) => list.included.has(f));
  const defaultOrder = docs.filter((f) => list.included.has(f));
  const sameOrder = chosen.length === defaultOrder.length && chosen.every((f, i) => f === defaultOrder[i]) && chosen.every((f) => docs.includes(f));
  return sameOrder ? { files: [], exclude: docs.filter((f) => !list.included.has(f)) } : { files: chosen, exclude: [] };
}

interface TreeItem { kind: 'dir' | 'file'; path: string; name: string; children: TreeItem[] }

/** Folders in the order of their first file: a folder is always one block of the list */
function buildTree(order: string[]): TreeItem[] {
  const root: TreeItem[] = [];
  const dirs = new Map<string, TreeItem>();
  for (const f of order) {
    const parts = f.split('/');
    let list = root;
    let path = '';
    for (const part of parts.slice(0, -1)) {
      path = path ? `${path}/${part}` : part;
      let d = dirs.get(path);
      if (!d) { d = { kind: 'dir', path, name: part, children: [] }; dirs.set(path, d); list.push(d); }
      list = d.children;
    }
    list.push({ kind: 'file', path: f, name: parts[parts.length - 1], children: [] });
  }
  return root;
}
const flatten = (items: TreeItem[]): string[] => items.flatMap((i) => (i.kind === 'file' ? [i.path] : flatten(i.children)));
const parentOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/')));
/** Dropped on the lower half of a row: after it */
const dropAfter = (e: React.DragEvent<HTMLElement>) => {
  const r = e.currentTarget.getBoundingClientRect();
  return e.clientY > r.top + r.height / 2;
};

/** Moves a file or a whole folder before or after another item of the same folder. */
function moveItem(order: string[], from: string, to: string, after: boolean): string[] {
  const tree = buildTree(order);
  const parent = parentOf(from);
  let list = tree;
  for (const part of parent ? parent.split('/') : []) list = list.find((i) => i.kind === 'dir' && i.name === part)?.children ?? [];
  const i = list.findIndex((x) => x.path === from);
  if (i < 0) return order;
  const [item] = list.splice(i, 1);
  const j = list.findIndex((x) => x.path === to);
  if (j < 0) return order;
  list.splice(after ? j + 1 : j, 0, item);
  return flatten(tree);
}

interface TreeProps {
  items: TreeItem[];
  depth: number;
  files: FileList;
  collapsed: Set<string>;
  drop: { path: string; after: boolean } | null;
  dragged: React.MutableRefObject<string | null>;
  onToggle: (paths: string[], on: boolean) => void;
  onCollapse: (path: string) => void;
  onDropHint: (hint: { path: string; after: boolean } | null) => void;
  onMove: (from: string, to: string, after: boolean) => void;
  toggleTip: string;
}

/** Box of a folder: ticked when every file is, a dash when only some are */
function DirCheck({ all, some, onChange }: { all: boolean; some: boolean; onChange: (on: boolean) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = some && !all; }, [all, some]);
  return <input ref={ref} type="checkbox" checked={all} onChange={() => onChange(!all)} />;
}

function FileTree(p: TreeProps) {
  return (
    <>
      {p.items.map((item) => {
        const paths = item.kind === 'file' ? [item.path] : flatten(item.children);
        const on = paths.filter((f) => p.files.included.has(f)).length;
        const open = item.kind === 'dir' && !p.collapsed.has(item.path);
        const hint = p.drop?.path === item.path ? (p.drop.after ? ' drop-after' : ' drop-before') : '';
        return (
          <li key={item.path} className={`${item.kind}${on ? '' : ' off'}`}>
            <div className={`pp-row${hint}`} style={{ paddingLeft: 6 + p.depth * 18 }} draggable
              onDragStart={(e) => {
                p.dragged.current = item.path;
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', item.path);
                e.stopPropagation();
              }}
              onDragOver={(e) => {
                const from = p.dragged.current;
                if (!from || from === item.path || parentOf(from) !== parentOf(item.path)) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                const after = dropAfter(e);
                if (p.drop?.path !== item.path || p.drop.after !== after) p.onDropHint({ path: item.path, after });
              }}
              onDragLeave={(e) => {
                // leaving the row for something that is not inside it: no line on this row any more
                if (!e.currentTarget.contains(e.relatedTarget as Node | null) && p.drop?.path === item.path) p.onDropHint(null);
              }}
              onDrop={(e) => {
                // the position is taken from the drop itself: the line shown is only a hint
                const from = p.dragged.current;
                p.dragged.current = null;
                p.onDropHint(null);
                if (!from || from === item.path || parentOf(from) !== parentOf(item.path)) return;
                e.preventDefault();
                p.onMove(from, item.path, dropAfter(e));
              }}
              onDragEnd={() => { p.dragged.current = null; p.onDropHint(null); }}>
              <span className="grip" aria-hidden>⋮⋮</span>
              {item.kind === 'dir'
                ? <button className="twisty" title={p.toggleTip} onClick={() => p.onCollapse(item.path)}>{open ? '▾' : '▸'}</button>
                : <span className="twisty" />}
              <label className="check">
                {item.kind === 'dir'
                  ? <DirCheck all={on === paths.length} some={on > 0} onChange={(b) => p.onToggle(paths, b)} />
                  : <input type="checkbox" checked={on > 0} onChange={(e) => p.onToggle(paths, e.target.checked)} />}
                <span className="name">{item.kind === 'dir' ? `${item.name}/` : item.name}</span>
                {item.kind === 'dir' && <span className="count">{on} / {paths.length}</span>}
              </label>
            </div>
            {open && <ul><FileTree {...p} items={item.children} depth={p.depth + 1} /></ul>}
          </li>
        );
      })}
    </>
  );
}

// ---------- fields (outside the panel: components made inside it would lose the focus at every key) ----------
function Text({ label, value, onChange, placeholder, hint, mono, disabled, error }: {
  label: string; value: string; onChange: (s: string) => void; placeholder?: string; hint?: ReactNode; mono?: boolean; disabled?: boolean; error?: boolean;
}) {
  return (
    <label className="field top">
      <span>{label}</span>
      <div>
        <input className={`text-input${mono ? ' mono' : ''}${error ? ' invalid' : ''}`} value={value} placeholder={placeholder} spellCheck={false}
          disabled={disabled} onChange={(e) => onChange(e.target.value)} />
        {hint && <div className="hint">{hint}</div>}
      </div>
    </label>
  );
}
function Check({ label, checked, onChange, hint, disabled, sub }: { label: string; checked: boolean; onChange: (b: boolean) => void; hint?: string; disabled?: boolean; sub?: boolean }) {
  return (
    <div className={`field top${sub ? ' sub' : ''}`}>
      <span />
      <div>
        <label className={`check${disabled ? ' disabled' : ''}`}><input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />{label}</label>
        {hint && <div className="hint">{hint}</div>}
      </div>
    </div>
  );
}
/** Options: value, label and, optionally, "not available" (greyed out, cannot be chosen) */
function Select<T extends string | number>({ label, value, options, onChange, hint }: {
  label: string; value: T; options: [T, string, boolean?][]; onChange: (x: T) => void; hint?: string;
}) {
  return (
    <label className="field top">
      <span>{label}</span>
      <div>
        <select value={String(value)} onChange={(e) => {
          const o = options.find(([x]) => String(x) === e.target.value);
          if (o) onChange(o[0]);
        }}>
          {options.map(([x, l, off]) => <option key={String(x)} value={String(x)} disabled={off}>{l}</option>)}
        </select>
        {hint && <div className="hint">{hint}</div>}
      </div>
    </label>
  );
}
function PathField({ label, value, onChange, onBrowse, browse, clear, hint }: {
  label: string; value: string; onChange: (s: string) => void; onBrowse: () => void; browse: string; clear: string; hint: string;
}) {
  return (
    <div className="field top">
      <span>{label}</span>
      <div>
        <div className="row">
          <input className="text-input" value={value} spellCheck={false} onChange={(e) => onChange(e.target.value)} />
          <button className="btn" onClick={onBrowse}>{browse}</button>
          {value && <button className="btn" onClick={() => onChange('')}>{clear}</button>}
        </div>
        <div className="hint">{hint}</div>
      </div>
    </div>
  );
}

/** Overlaps in the footer, with the codes of core (geometry.ts): the preview and the PDF wait until they are fixed */
function footerProblems(f: PrintSettings['footer'], hasImage: boolean): WarningInfo[] {
  const out: WarningInfo[] = [];
  const add = (code: string, slot: Slot) => out.push({ source: 'config', severity: 'error', code, args: [slot], message: code });
  if (hasImage && f.pageNumber === f.imagePosition) add('footerImageAndNumber', f.imagePosition);
  for (const s of SLOTS) {
    if (!f[s].trim()) continue;
    if (f.pageNumber === s) add('footerNumberHidesText', s);
    else if (hasImage && f.imagePosition === s) add('footerImageHidesText', s);
  }
  return out;
}

export function PrintPanel({ ws, busy, onSave, onPreview, onGenerate, onClose, initialPage, saveAll, onSaveAll, onMove }: Props) {
  useRestoreFocus();
  const t = useT();
  const lang = useContext(LanguageContext);
  const info = ws.print;
  const [page, setPage] = useState<Page>(initialPage ?? 'document');
  const [v, setV] = useState<PrintSettings>(() => structuredClone(info.values));
  const [files, setFiles] = useState<FileList>(() => initialFiles(ws));
  const [filesTouched, setFilesTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const dragged = useRef<string | null>(null);
  const [drop, setDrop] = useState<{ path: string; after: boolean } | null>(null);

  // the saved settings changed (saved from here, configuration edited on disk): start from them. Other updates of
  // the workspace (a file saved, a warning) keep what is being edited
  const savedKey = JSON.stringify([info.values, ws.files, info.documents]);
  const wsRef = useRef(ws);
  wsRef.current = ws;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setV(structuredClone(wsRef.current.print.values));
    setFiles(initialFiles(wsRef.current));
    setFilesTouched(false);
  }, [savedKey]);

  /** The settings as they will be written or printed */
  const values = useMemo<PrintSettings>(() => (filesTouched ? { ...v, ...filesValues(files, info.documents) } : v), [v, files, filesTouched, info.documents]);
  const dirty = JSON.stringify(values) !== JSON.stringify(info.values);

  const set = <K extends keyof PrintSettings>(k: K, value: PrintSettings[K]) => setV((o) => ({ ...o, [k]: value }));
  const setIn = <K extends 'page' | 'header' | 'footer' | 'code' | 'excludeZone' | 'lint'>(k: K, patch: Partial<PrintSettings[K]>) =>
    setV((o) => ({ ...o, [k]: { ...o[k], ...patch } }));
  const touchFiles = (next: FileList) => { setFiles(next); setFilesTouched(true); };

  /** Keys that describe this document and its files: kept when the settings of another project are taken */
  const OWN_KEYS = ['title', 'subtitle', 'author', 'version', 'date', 'output', 'files', 'exclude'] as const;
  /** Settings taken from another project (shown, not saved): where from, for the header */
  const [taken, setTaken] = useState<{ from: string; path: string } | null>(null);
  const [takeError, setTakeError] = useState('');
  useEffect(() => { if (!dirty) setTaken(null); }, [dirty]);
  /** "Use the settings of another project": everything but the data of this document and its files */
  const takeFrom = async () => {
    setTakeError('');
    try {
      const r = await api.settingsFrom(ws.id);
      if (!r) return;
      setV((o) => {
        const next = structuredClone(r.values);
        for (const k of OWN_KEYS) (next as unknown as Record<string, unknown>)[k] = o[k];
        return next;
      });
      setTaken({ from: r.from, path: r.path });
    } catch (e) {
      setTakeError(String((e as Error).message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy && !document.querySelector('.print-preview, .dialog.confirm')) { e.preventDefault(); onClose(dirty); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dirty, busy, onClose]);

  const save = async () => {
    setSaving(true);
    try { await onSave(values); } finally { setSaving(false); }
  };

  const pickImage = async (key: 'logo' | 'image') => {
    // paths from the root: the dialog starts there
    const p = await api.pickImage(`${ws.id}/.`);
    if (!p) return;
    if (key === 'logo') setIn('header', { logo: p.src });
    else setIn('footer', { image: p.src });
  };
  const pickFolder = async () => {
    const p = await api.pickOutputFolder(ws.id, v.outputDir);
    if (p !== null) set('outputDir', p);
  };

  const hasImage = !!v.footer.image.trim() || info.autoFooterImage;
  const problems = useMemo(() => footerProblems(values.footer, hasImage), [values.footer, hasImage]);
  const docLang = v.lang.trim() || info.defaultLang;
  const autoAuthor = v.authorFromGit ? (v.authorFromGitAll ? info.autoAuthors : info.autoAuthor) : '';
  // "Empty = value (where it comes from)"
  const titleFrom = info.autoTitleSource.kind === 'heading' ? t('srcHeading', info.autoTitleSource.file)
    : t(info.autoTitleSource.kind === 'file' ? 'srcFileName' : 'srcFolderName');
  const tag = info.autoTag?.tag ?? '';
  const authorFrom = v.authorFromGitAll ? t('srcTagAuthors', tag) : t(info.autoTag?.tagger ? 'srcTagger' : 'srcTagCommit', tag);
  // date: the one written, else today or the day of the latest Git tag (today without tags)
  const tagDay = v.dateFromTag && info.autoTagDate;
  const autoDate = v.dateAuto ? (tagDay || info.autoToday) : '';
  const dateFrom = tagDay ? t('srcTagDate', tag) : v.dateFromTag ? t('srcTodayNoTag') : t('srcToday');

  // ---------- pages ----------
  const docPage = (
    <>
      <Text label={t('ppDocTitle')} value={v.title} onChange={(s) => set('title', s)} placeholder={info.autoTitle} hint={t('ppEmptyFrom', info.autoTitle, titleFrom)} />
      <Text label={t('ppSubtitle')} value={v.subtitle} onChange={(s) => set('subtitle', s)} />
      <Text label={t('ppAuthor')} value={v.author} onChange={(s) => set('author', s)} placeholder={autoAuthor}
        hint={`${autoAuthor ? t('ppEmptyFrom', autoAuthor, authorFrom) : t('ppEmptyHint', t('ppNone'))} · ${t('ppAuthorsSep')}`} />
      {/* the Git boxes count only with the field empty: a name written by hand turns them off */}
      <Check label={t('ppAuthorFromGit')} checked={v.authorFromGit} disabled={!!v.author.trim()} onChange={(b) => set('authorFromGit', b)} />
      <Check label={t('ppAuthorFromGitAll')} checked={v.authorFromGitAll} disabled={!v.authorFromGit || !!v.author.trim()} sub onChange={(b) => set('authorFromGitAll', b)} />
      <Text label={t('ppVersion')} value={v.version} onChange={(s) => set('version', s)} placeholder={v.versionFromGit ? info.autoVersion : ''}
        hint={v.versionFromGit && info.autoVersion ? t('ppEmptyFrom', info.autoVersion, t('srcTag')) : t('ppEmptyHint', t('ppNone'))} />
      <Check label={t('ppVersionFromGit')} checked={v.versionFromGit} disabled={!!v.version.trim()} onChange={(b) => set('versionFromGit', b)} />
      <Text label={t('ppDate')} value={v.date} onChange={(s) => set('date', s)} placeholder={autoDate}
        hint={autoDate ? t('ppEmptyFrom', autoDate, dateFrom) : t('ppEmptyHint', t('ppNone'))} />
      {/* like author and version: a date written by hand turns the automatic choice off */}
      <Check label={t('ppDateAuto')} checked={v.dateAuto} disabled={!!v.date.trim()} onChange={(b) => set('dateAuto', b)} />
      <div className="field sub">
        <span />
        <div className="date-from" role="radiogroup">
          <label className={`check${!v.dateAuto || v.date.trim() ? ' disabled' : ''}`}>
            <input type="radio" checked={!v.dateFromTag} disabled={!v.dateAuto || !!v.date.trim()} onChange={() => set('dateFromTag', false)} />{t('ppDateToday')}
          </label>
          <label className={`check${!v.dateAuto || v.date.trim() ? ' disabled' : ''}`}>
            <input type="radio" checked={v.dateFromTag} disabled={!v.dateAuto || !!v.date.trim()} onChange={() => set('dateFromTag', true)} />{t('ppDateTag')}
          </label>
        </div>
      </div>
      <Check label={t('ppShowDate')} checked={v.showDate} onChange={(b) => set('showDate', b)} />
      <Select label={t('ppLang')} value={v.lang} hint={t('ppLangHint')}
        options={[
          ['', t('ppLangApp', LANG_NAMES[info.defaultLang] ?? info.defaultLang)], ['it', 'Italiano (it)'], ['en', 'English (en)'],
          ...(['', 'it', 'en'].includes(v.lang) ? [] : [[v.lang, v.lang] as [string, string]]),
        ]}
        onChange={(x) => set('lang', x)} />
      <Text label={t('ppOutput')} value={v.output} onChange={(s) => set('output', s)}
        placeholder={pdfName(values.title.trim() || info.autoTitle, values.version.trim() || (values.versionFromGit ? info.autoVersion : ''), '', v.outputUnderscore)}
        hint={v.output.trim() ? `→ ${pdfName('', '', v.output, v.outputUnderscore)}` : undefined} />
      <Check label={t('ppUnderscore')} checked={v.outputUnderscore} onChange={(b) => set('outputUnderscore', b)} hint={t('ppUnderscoreHint')} />
      <PathField label={t('ppOutputDir')} value={v.outputDir} onChange={(s) => set('outputDir', s)} onBrowse={() => void pickFolder()}
        browse={t('imgBrowse')} clear={t('ppClear')} hint={t('ppOutputDirHint')} />
    </>
  );

  const handwritten = [...info.values.files, ...info.values.exclude].filter((p) => GLOB.test(p));
  const tree = useMemo(() => buildTree(files.order), [files.order]);
  const filesPage = (
    <div className="pp-files-page">
      <div className="hint">{t('ppFilesHint')}</div>
      {handwritten.length > 0 && <div className="pp-note">{t('ppFilesPatterns', handwritten.join(', '))}</div>}
      <ul className="pp-tree">
        <FileTree items={tree} depth={0} files={files} collapsed={collapsed} drop={drop} dragged={dragged} toggleTip={t('ppFolderToggle')}
          onToggle={(paths, on) => {
            const included = new Set(files.included);
            for (const f of paths) { if (on) included.add(f); else included.delete(f); }
            touchFiles({ ...files, included });
          }}
          onCollapse={(path) => setCollapsed((c) => { const n = new Set(c); if (n.has(path)) n.delete(path); else n.add(path); return n; })}
          onDropHint={setDrop}
          onMove={(from, to, after) => touchFiles({ ...files, order: moveItem(files.order, from, to, after) })} />
      </ul>
      <div className="row">
        <span className="hint">{t('ppFilesCount', files.order.filter((f) => files.included.has(f)).length, files.order.length)}</span>
        <span className="spacer" />
        <button className="btn small" title={t('ppFilesResetTip')}
          onClick={() => touchFiles({ order: [...info.documents], included: new Set(info.documents) })}>{t('ppFilesReset')}</button>
      </div>
    </div>
  );

  const m = v.page.margins;
  const markerPair = (label: string, value: { start: string; stop: string }, onChange: (x: Partial<{ start: string; stop: string }>) => void, hint: string) => (
    <div className="field top">
      <span>{label}</span>
      <div>
        <div className="row">
          <input className="text-input mono" aria-label={t('ppStart')} value={value.start} spellCheck={false} onChange={(e) => onChange({ start: e.target.value })} />
          <input className="text-input mono" aria-label={t('ppStop')} value={value.stop} spellCheck={false} onChange={(e) => onChange({ stop: e.target.value })} />
        </div>
        <div className="hint">{hint}</div>
      </div>
    </div>
  );
  const pagePage = (
    <>
      <Select label={t('ppSize')} value={SIZES.find((s) => s.toUpperCase() === v.page.size.toUpperCase()) ?? v.page.size}
        options={SIZES.map((s) => [s, s] as [string, string])} onChange={(x) => setIn('page', { size: x })} />
      <Select label={t('ppOrientation')} value={v.page.orientation}
        options={[['portrait', t('ppPortrait')], ['landscape', t('ppLandscape')]]} onChange={(x) => setIn('page', { orientation: x })} />
      <div className="field top">
        <span>{t('ppMargins')}</span>
        <div>
          <div className="pp-margins">
            {(['top', 'bottom', 'left', 'right'] as const).map((k) => (
              <label key={k}>
                <span>{t(k === 'top' ? 'ppTop' : k === 'bottom' ? 'ppBottom' : k === 'left' ? 'ppLeft' : 'ppRight')}</span>
                <input className="text-input" value={m[k]} spellCheck={false} onChange={(e) => setIn('page', { margins: { ...m, [k]: e.target.value } })} />
              </label>
            ))}
          </div>
          <div className="hint">{t('ppMarginsHint')}</div>
        </div>
      </div>
      <Check label={t('ppCover')} checked={v.cover} onChange={(b) => set('cover', b)} />
      <Check label={t('ppToc')} checked={v.toc} onChange={(b) => set('toc', b)} />
      {v.toc && <>
        <Text label={t('ppTocTitle')} value={v.tocTitle} onChange={(s) => set('tocTitle', s)}
          placeholder={docLang.toLowerCase().startsWith('it') ? 'Indice' : 'Table of Contents'} />
        <Select label={t('ppTocDepth')} value={v.tocDepth} options={[1, 2, 3, 4, 5, 6].map((n) => [n, String(n)] as [number, string])}
          onChange={(x) => set('tocDepth', x)} />
      </>}
      <Check label={t('ppCodeColors')} checked={v.code.colors} onChange={(b) => setIn('code', { colors: b })} hint={t('ppCodeColorsHint')} />
      {markerPair(t('ppExcludeZone'), v.excludeZone, (x) => setIn('excludeZone', x), t('ppExcludeZoneHint', v.excludeZone.start, v.excludeZone.stop))}
    </>
  );

  const slotLabel = (s: Slot) => t(s === 'left' ? 'ppLeft' : s === 'center' ? 'ppCenter' : 'ppRight');
  const f = v.footer;
  /** What takes a position of the footer (its text cannot be shown there) */
  const takenBy = (s: Slot): string | null => (f.pageNumber === s ? t('ppSlotTakenNumber') : hasImage && f.imagePosition === s ? t('ppSlotTakenImage') : null);
  const setPageNumber = (x: PrintSettings['footer']['pageNumber']) => {
    // the image moves out of the way, to a free position (without text, if there is one)
    let imagePosition = f.imagePosition;
    if (x === imagePosition) imagePosition = SLOTS.filter((s) => s !== x).sort((a, b) => Number(!!f[a].trim()) - Number(!!f[b].trim()))[0];
    setIn('footer', { pageNumber: x, imagePosition });
  };
  const examples = [['{page} / {pages}', '3 / 12'], docLang.toLowerCase().startsWith('it') ? ['Pagina {page} di {pages}', 'Pagina 3 di 12'] : ['Page {page} of {pages}', 'Page 3 of 12']];
  // in columns, top to bottom then left to right (the grid flows by column, two rows)
  const placeholders: [string, TextKey][] = [
    ['{title}', 'phTitle'], ['{subtitle}', 'phSubtitle'], ['{section}', 'phSection'], ['{author}', 'phAuthor'],
    ['{version}', 'phVersion'], ['{date}', 'phDate'], ['{page}', 'phPage'], ['{pages}', 'phPages'],
  ];
  /** A header text with the values of the document (the chapter changes page by page: its name stands for it) */
  const resolved = (tpl: string) => {
    const vars: Record<string, string> = {
      title: v.title.trim() || info.autoTitle, subtitle: v.subtitle.trim(), author: v.author.trim() || autoAuthor,
      version: v.version.trim() || (v.versionFromGit ? info.autoVersion : ''),
      date: v.date.trim() || autoDate, page: '3', pages: '12', section: `‹${t('phSection')}›`,
    };
    return tpl.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m).replace(/\s+/g, ' ').trim();
  };
  const resultHint = (tpl: string) => (tpl.trim() ? <span className="pp-result">{t('ppResult')} <b>{resolved(tpl) || '—'}</b></span> : undefined);
  const hfPage = (
    <>
      <h3>{t('ppHeader')}</h3>
      <Text label={t('ppLeft')} value={v.header.left} onChange={(s) => setIn('header', { left: s })} mono hint={resultHint(v.header.left)} />
      <Text label={t('ppRight')} value={v.header.right} onChange={(s) => setIn('header', { right: s })} mono hint={resultHint(v.header.right)} />
      <PathField label={t('ppLogo')} value={v.header.logo} onChange={(s) => setIn('header', { logo: s })} onBrowse={() => void pickImage('logo')}
        browse={t('imgBrowse')} clear={t('ppClear')} hint={t('ppImageAuto', 'header')} />
      <h3>{t('ppFooter')}</h3>
      <Select label={t('ppPageNumber')} value={f.pageNumber}
        options={[...SLOTS.map((s) => [s, slotLabel(s), hasImage && f.imagePosition === s] as [Slot, string, boolean]), ['off', t('ppOff')]]}
        onChange={setPageNumber} />
      {f.pageNumber !== 'off' && <Text label={t('ppPageFormat')} value={f.pageFormat} onChange={(s) => setIn('footer', { pageFormat: s })} mono
        hint={<span className="examples">{t('ppExamples')}{examples.map(([x, r]) => (
          <button key={x} className="btn small" title={t('ppUseExample')} onClick={(e) => { e.preventDefault(); setIn('footer', { pageFormat: x }); }}>
            <code>{x}</code> → {r}
          </button>
        ))}</span>} />}
      <PathField label={t('ppImage')} value={f.image} onChange={(s) => setIn('footer', { image: s })} onBrowse={() => void pickImage('image')}
        browse={t('imgBrowse')} clear={t('ppClear')} hint={t('ppImageAuto', 'footer')} />
      {hasImage && <Select label={t('ppImagePosition')} value={f.imagePosition}
        options={SLOTS.map((s) => [s, slotLabel(s), f.pageNumber === s] as [Slot, string, boolean])}
        onChange={(x) => setIn('footer', { imagePosition: x })} />}
      {SLOTS.map((s) => {
        const taken = takenBy(s);
        // a text already written in a taken position stays editable, to be removed
        return <Text key={s} label={slotLabel(s)} value={f[s]} onChange={(x) => setIn('footer', { [s]: x })} mono
          disabled={!!taken && !f[s]} error={!!taken && !!f[s]} placeholder={taken ?? ''} />;
      })}
      {problems.map((p) => <div key={p.code + String(p.args)} className="input-error">{warningText(lang, p)}</div>)}
      <div className="pp-placeholders">
        <div className="hint">{t('ppPlaceholders')}</div>
        <div className="ph-grid">
          {placeholders.map(([p, k]) => <div key={p}><code>{p}</code> {t(k)}</div>)}
        </div>
      </div>
    </>
  );

  const own = v.lint.rules;
  const ruleOn = (r: string) => (r in own ? own[r] !== false : info.lintInherited[r]);
  const setRule = (r: string, on: boolean) => {
    const next = { ...own };
    if (on === info.lintInherited[r]) delete next[r]; else next[r] = on;
    setIn('lint', { rules: next });
  };
  const rules = Object.keys(info.lintInherited);
  const warningsPage = (
    <>
      <h3>{t('markersTitle')}</h3>
      <MarkerChoice value={v.lint.markers as MarkerValue} onChange={(x) => setIn('lint', { markers: x })} inherit={info.appMarkerStyle}
        custom={<>
          <div className="row">
            <input className="text-input mono" aria-label={t('ppStart')} value={v.lint.start} spellCheck={false} onChange={(e) => setIn('lint', { start: e.target.value })} />
            <input className="text-input mono" aria-label={t('ppStop')} value={v.lint.stop} spellCheck={false} onChange={(e) => setIn('lint', { stop: e.target.value })} />
          </div>
          <div className="hint">{t('ppLintMarkersHint', v.lint.start || '…', v.lint.stop || '…')}</div>
        </>} />
      <h3>{t('ppLintRules')}</h3>
      <div className="hint">{t('ppLintRulesHint', info.lintFile ? t('ppLintRulesBaseFile', info.lintFile) : t('ppLintRulesBase'))}</div>
      {!info.lintEnabled && <div className="pp-note">{t('ppLintOff')}</div>}
      <RuleList rules={rules} checked={ruleOn} onToggle={setRule}
        tag={(r) => (r in own ? <span className="rule-own" title={t('ppLintRuleOwnTip')}>{t('ppLintRuleOwn')}</span> : null)} />
      <div className="row">
        <span className="spacer" />
        <button className="btn small" title={t('ppLintRulesResetTip')} disabled={!rules.some((r) => r in own)}
          onClick={() => setIn('lint', { rules: Object.fromEntries(Object.entries(own).filter(([k]) => !rules.includes(k))) })}>{t('ppLintRulesReset')}</button>
      </div>
    </>
  );

  const source = info.external ? t('ppExternal', ws.configSources[0] ?? '')
    : ws.config.kind === 'none' ? t('ppNotSaved') : t('ppSavedIn', ws.configSources.join(', '));
  const blocked = problems.length > 0;

  return (
    <div className="backdrop pp-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(dirty); }}>
      <div className="dialog print-panel" role="dialog" aria-label={t('ppTitle')}>
        <div className="dialog-head">
          {t('ppTitle')} · {ws.title}{dirty && <span className="pp-dirty">{t('ppUnsaved')}</span>}
          {taken && dirty && <span className="pp-taken hint" title={taken.path}>{t('ppFromOtherTaken', taken.from)}</span>}
          {takeError && <span className="pp-taken input-error" title={takeError}>{takeError}</span>}
          <span className="spacer" />
          <button className="btn small" title={t('ppFromOtherTip')} onClick={() => void takeFrom()} disabled={busy || saving}>{t('ppFromOther')}</button>
          <button className="btn icon small" title={t('dismiss')} aria-label={t('dismiss')} onClick={() => onClose(dirty)} disabled={busy}><IconClose /></button>
        </div>
        <div className="pp-body">
          <nav className="pp-nav">
            {PAGES.map(([p, key]) => (
              <button key={p} className={`pp-tab${page === p ? ' active' : ''}${p === 'headerFooter' && blocked ? ' has-error' : ''}`} onClick={() => setPage(p)}>{t(key)}</button>
            ))}
          </nav>
          <div className="pp-page dialog-body">
            {page === 'document' && docPage}
            {page === 'files' && (ws.singleFile ? <div className="hint">{ws.files[0]}</div> : filesPage)}
            {page === 'page' && pagePage}
            {page === 'headerFooter' && hfPage}
            {page === 'warnings' && warningsPage}
          </div>
        </div>
        {blocked && <div className="pp-blocked input-error">{t('ppBlocked')}</div>}
        <div className="dialog-actions">
          <button className="btn" title={t('ppSaveTip')} onClick={() => void save()} disabled={saving || busy || info.external}>{t('ppSave')}</button>
          <select className="pp-mode" value={saveAll ? 'all' : 'diff'} disabled={info.external} title={saveAll ? t('ppSaveAllTip') : t('ppSaveDiffTip')}
            onChange={(e) => onSaveAll(e.target.value === 'all')}>
            <option value="all">{t('ppSaveAll')}</option>
            <option value="diff">{t('ppSaveDiff')}</option>
          </select>
          <div className="pp-where">
          <span className="pp-source hint" title={source}>{source}</span>
          {info.moveTo && (
            <button className="pp-move" disabled={dirty || saving || busy}
              title={dirty ? t('ppMoveDirty') : info.moveTo.kind === 'yaml' ? t('ppMoveYamlTip') : t('ppMoveBlockTip', info.moveTo.file)}
              onClick={() => info.moveTo && onMove(info.moveTo.kind)}>
              {info.moveTo.kind === 'yaml' ? t('ppMoveTo', 'bindmd.yaml') : t('ppMoveTo', info.moveTo.file)}
            </button>
          )}
          </div>
          <button className="btn" title={t('ppPreviewTip')} onClick={() => onPreview(values)} disabled={busy || blocked}>{t('ppPreview')}</button>
          <button className="btn primary" title={t('ppGenerateTip')} onClick={() => onGenerate(values)} disabled={busy || blocked || !ws.files.length}>{t('generatePdf')}</button>
        </div>
      </div>
    </div>
  );
}

/**
 * PDF name as core makes it (defaultPdfName / safeFileName in core/src/project/project.ts): `output`, else
 * "<Title>_<Version>"; characters invalid on Windows become "_", spaces too with `underscore`.
 */
function pdfName(title: string, version: string, output: string, underscore: boolean): string {
  const custom = (output.trim().replace(/\\/g, '/').split('/').pop() ?? '').replace(/\.pdf$/i, '');
  // eslint-disable-next-line no-control-regex
  let s = (custom || title + (version ? `_${version}` : '')).replace(/\s*[\x00-\x1f\\/:*?"<>|]+\s*/g, '_').replace(/\s+/g, underscore ? '_' : ' ');
  if (underscore) s = s.replace(/_{2,}/g, '_');
  s = s.replace(/^[\s.]+|[\s.]+$/g, '');
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(s)) s = `_${s}`;
  return `${s || 'document'}.pdf`;
}

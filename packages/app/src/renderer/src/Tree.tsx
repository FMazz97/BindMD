// File tree of the workspace: folders, documents (a crossed printer when left out of the PDF), images and YAML. Other files and the folders without any of those are dimmed: other files never open, those folders open only if
// the setting says so.
import { useMemo, useRef } from 'react';
import type { TreeNode } from '../../shared/types';
import { IconChevron, IconFile, IconGear, IconImage, IconMarkdown, IconNewFile, IconNewFolder, IconPrint, IconPrintOff, IconRename } from './icons';
import { useT } from './i18n';

interface Props {
  nodes: TreeNode[];
  selected: string | null;
  /** File of the active tab (blue bar on the left, as the summary of its project) */
  active?: string | null;
  expanded: Set<string>;
  /** Moves the highlighted row (click, arrow keys) */
  onSelect: (node: TreeNode) => void;
  /** Opens a file: click (the keyboard stays in the tree, focus false), Enter or double click (to the editor) */
  onActivate: (node: TreeNode, focus: boolean) => void;
  onToggle: (path: string) => void;
  /** Right click on a row, or on the empty area (null); menu key: on the selected row, `at` under the start of its name */
  onContextMenu?: (node: TreeNode | null, at?: { x: number; y: number }) => void;
  /** Buttons of a folder row (hover) and F2: new file, new folder, rename */
  onAction?: (node: TreeNode, action: TreeRowAction) => void;
  /** Folders without documents, YAML or images open too (app setting) */
  openMuted: boolean;
  /** Files BindMD does not open are listed (app setting) */
  showOther: boolean;
}

/** Left padding of the rows */
const PAD = 6;
const isConfig = (name: string) => /^(bindmd|\.markdownlint)\.ya?ml$/i.test(name);

export type TreeRowAction = 'newFile' | 'newFolder' | 'rename';

/** The folder can be opened in the tree */
export const canOpen = (node: TreeNode, openMuted: boolean) => node.kind === 'dir' && (!node.muted || openMuted);

interface Row { node: TreeNode; depth: number }

function flatten(nodes: TreeNode[], expanded: Set<string>, openMuted: boolean, showOther: boolean, depth = 0, out: Row[] = []): Row[] {
  for (const node of nodes) {
    if (node.kind === 'other' && !showOther) continue;
    out.push({ node, depth });
    if (canOpen(node, openMuted) && expanded.has(node.path)) flatten(node.children ?? [], expanded, openMuted, showOther, depth + 1, out);
  }
  return out;
}

/** All folder paths with something to open, to expand a small tree completely when it opens. */
export function allDirs(nodes: TreeNode[], out: string[] = []): string[] {
  for (const n of nodes) if (n.kind === 'dir' && !n.muted) { out.push(n.path); allDirs(n.children ?? [], out); }
  return out;
}

export function countNodes(nodes: TreeNode[]): number {
  return nodes.reduce((sum, n) => sum + 1 + countNodes(n.children ?? []), 0);
}

export function Tree({ nodes, selected, active, expanded, onSelect, onActivate, onToggle, onContextMenu, onAction, openMuted, showOther }: Props) {
  const t = useT();
  const rows = useMemo(() => flatten(nodes, expanded, openMuted, showOther), [nodes, expanded, openMuted, showOther]);

  const box = useRef<HTMLDivElement>(null);
  /** Time of the last menu key (or Shift+F10): the context menu event that follows comes from the keyboard */
  const menuKey = useRef(0);
  /** Context menu of the selected row, under the start of its name */
  const keyboardMenu = () => {
    const row = rows.find((r) => r.node.path === selected);
    const el = box.current?.querySelector<HTMLElement>('.tree-row.selected');
    if (!onContextMenu) return;
    if (!row || !el) { onContextMenu(null); return; }
    const r = el.getBoundingClientRect();
    const name = el.querySelector('.name')?.getBoundingClientRect() ?? r;
    onContextMenu(row.node, { x: Math.round(name.left), y: Math.round(r.bottom) });
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const i = rows.findIndex((r) => r.node.path === selected);
    const row = rows[i];
    if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) { menuKey.current = Date.now(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      // other files cannot be chosen: the arrows skip them
      const step = e.key === 'ArrowDown' ? 1 : -1;
      let j = i < 0 ? (step > 0 ? 0 : rows.length - 1) : i + step;
      while (rows[j] && rows[j].node.kind === 'other') j += step;
      if (rows[j]) onSelect(rows[j].node);
    } else if (row && row.node.kind !== 'other' && e.key === 'F2' && onAction) {
      e.preventDefault();
      onAction(row.node, 'rename');
    } else if (row?.node.kind === 'dir' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Enter')) {
      if (!canOpen(row.node, openMuted)) return;
      const open = expanded.has(row.node.path);
      if (e.key === 'Enter' || (e.key === 'ArrowRight') !== open) onToggle(row.node.path);
    } else if (row && row.node.kind !== 'other' && e.key === 'Enter') {
      onActivate(row.node, true);
    }
  };
  const button = (node: TreeNode, action: TreeRowAction, title: string, icon: React.ReactNode) => (
    <button className="row-btn" title={title} tabIndex={-1}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => { e.stopPropagation(); onSelect(node); onAction?.(node, action); }}>{icon}</button>
  );

  /** Printer of a document, only a sign (the files of the PDF are chosen in the print panel): crossed when left out */
  const printMark = (node: TreeNode) => (
    <span className={`print-mark${node.included ? '' : ' off'}`} title={t(node.included ? 'includedInPdf' : 'notIncludedInPdf')}>
      {node.included ? <IconPrint /> : <IconPrintOff />}
    </span>
  );

  return (
    <div className="tree" ref={box} tabIndex={0} onKeyDown={onKeyDown} role="tree"
      onContextMenu={(e) => {
        if (!onContextMenu) return;
        e.preventDefault();
        // the menu key sends the event to the tree (it has the keyboard), not to a row
        if (Date.now() - menuKey.current < 1000) { menuKey.current = 0; keyboardMenu(); } else onContextMenu(null);
      }}>
      {rows.map(({ node, depth }) => {
        // documents (.md, .txt): a printer at the end of the row, crossed and always visible when left out of the PDF,
        // else only with the mouse over (or on the selected row)
        const excluded = node.kind === 'md' && !node.included;
        const other = node.kind === 'other';
        const muted = node.kind === 'dir' && !!node.muted;
        const openable = canOpen(node, openMuted);
        return (
          <div
            key={node.path}
            role="treeitem"
            className={`tree-row${node.path === selected ? ' selected' : ''}${node.path === active ? ' active-file' : ''}${excluded ? ' excluded' : ''}${other ? ' other' : ''}${muted ? ' muted' : ''}`}
            style={{ paddingLeft: PAD + depth * 14 }}
            title={node.kind === 'md' ? `${node.path}\n${t(node.included ? 'includedInPdf' : 'notIncludedInPdf')}`
              : other ? `${node.path}\n${t('treeOtherFile')}` : muted ? `${node.path}\n${t('treeMutedFolder')}` : node.path}
            onClick={() => {
              if (other) return;
              onSelect(node);
              if (node.kind === 'dir') { if (openable) onToggle(node.path); } else onActivate(node, false);
            }}
            onDoubleClick={() => { if (node.kind !== 'dir' && !other) onActivate(node, true); }}
            onContextMenu={(e) => { if (onContextMenu) { e.preventDefault(); e.stopPropagation(); onContextMenu(node); } }}
          >
            {/* vertical guides of the levels, as in VS Code */}
            {Array.from({ length: depth }, (_, i) => <span key={i} className="guide" style={{ left: PAD + i * 14 + 8 }} />)}
            {/* folders: chevron, then the name; files: their icon in the place of the chevron, on the guide line */}
            {node.kind === 'dir'
              ? <span className="chev">{openable && <IconChevron open={expanded.has(node.path)} />}</span>
              : <span className="chev">
                {node.kind === 'md' && (/\.txt$/i.test(node.name) ? <IconFile /> : <IconMarkdown />)}
                {node.kind === 'image' && <IconImage />}
                {node.kind === 'yaml' && (isConfig(node.name) ? <IconGear /> : <IconFile />)}
                {other && <IconFile />}
              </span>}
            <span className="name">{node.name}</span>
            <span className="row-end">
              {onAction && !other && (
                <span className="row-actions">
                  {node.kind === 'dir' && button(node, 'newFile', t('treeNewFile'), <IconNewFile />)}
                  {node.kind === 'dir' && button(node, 'newFolder', t('treeNewFolder'), <IconNewFolder />)}
                  {button(node, 'rename', t('treeRename'), <IconRename />)}
                  {node.kind === 'md' && node.included && printMark(node)}
                </span>
              )}
              {excluded && printMark(node)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

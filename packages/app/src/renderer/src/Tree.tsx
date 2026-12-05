// File tree of the workspace: folders, Markdown files (dimmed when not in the PDF) and images.
import { useMemo } from 'react';
import type { TreeNode } from '../../shared/types';
import { IconChevron, IconFile, IconImage, IconMarkdown } from './icons';
import { useT } from './i18n';

interface Props {
  nodes: TreeNode[];
  selected: string | null;
  expanded: Set<string>;
  /** Moves the highlighted row (click, arrow keys) */
  onSelect: (node: TreeNode) => void;
  /** Opens a file (click, Enter) */
  onActivate: (node: TreeNode) => void;
  onToggle: (path: string) => void;
  /** Right click on a row, or on the empty area (null) */
  onContextMenu?: (node: TreeNode | null) => void;
}

interface Row { node: TreeNode; depth: number }

function flatten(nodes: TreeNode[], expanded: Set<string>, depth = 0, out: Row[] = []): Row[] {
  for (const node of nodes) {
    out.push({ node, depth });
    if (node.kind === 'dir' && expanded.has(node.path)) flatten(node.children ?? [], expanded, depth + 1, out);
  }
  return out;
}

/** All folder paths, to expand a small tree completely when it opens. */
export function allDirs(nodes: TreeNode[], out: string[] = []): string[] {
  for (const n of nodes) if (n.kind === 'dir') { out.push(n.path); allDirs(n.children ?? [], out); }
  return out;
}

export function countNodes(nodes: TreeNode[]): number {
  return nodes.reduce((sum, n) => sum + 1 + countNodes(n.children ?? []), 0);
}

export function Tree({ nodes, selected, expanded, onSelect, onActivate, onToggle, onContextMenu }: Props) {
  const t = useT();
  const rows = useMemo(() => flatten(nodes, expanded), [nodes, expanded]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const i = rows.findIndex((r) => r.node.path === selected);
    const row = rows[i];
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = rows[Math.min(rows.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))];
      if (next) onSelect(next.node);
    } else if (row?.node.kind === 'dir' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Enter')) {
      const open = expanded.has(row.node.path);
      if (e.key === 'Enter' || (e.key === 'ArrowRight') !== open) onToggle(row.node.path);
    } else if (row && e.key === 'Enter') {
      onActivate(row.node);
    }
  };

  return (
    <div className="tree" tabIndex={0} onKeyDown={onKeyDown} role="tree"
      onContextMenu={(e) => { if (onContextMenu) { e.preventDefault(); onContextMenu(null); } }}>
      {rows.map(({ node, depth }) => {
        const excluded = node.kind === 'md' && !node.included;
        return (
          <div
            key={node.path}
            role="treeitem"
            className={`tree-row${node.path === selected ? ' selected' : ''}${excluded ? ' excluded' : ''}`}
            style={{ paddingLeft: 6 + depth * 14 }}
            title={node.kind === 'md' ? `${node.path}\n${t(node.included ? 'includedInPdf' : 'notIncludedInPdf')}` : node.path}
            onClick={() => { onSelect(node); if (node.kind === 'dir') onToggle(node.path); else onActivate(node); }}
            onContextMenu={(e) => { if (onContextMenu) { e.preventDefault(); e.stopPropagation(); onContextMenu(node); } }}
          >
            {/* vertical guides of the levels, as in VS Code */}
            {Array.from({ length: depth }, (_, i) => <span key={i} className="guide" style={{ left: 6 + i * 14 + 8 }} />)}
            {/* folders: chevron, then the name; files: their icon in the place of the chevron, on the guide line */}
            {node.kind === 'dir'
              ? <span className="chev"><IconChevron open={expanded.has(node.path)} /></span>
              : <span className="chev">
                {node.kind === 'md' && (/\.txt$/i.test(node.name) ? <IconFile /> : <IconMarkdown />)}
                {node.kind === 'image' && <IconImage />}
                {node.kind === 'yaml' && <IconFile />}
              </span>}
            <span className="name">{node.name}</span>
          </div>
        );
      })}
    </div>
  );
}

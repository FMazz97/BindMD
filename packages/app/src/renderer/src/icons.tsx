// Small line icons (16 px), drawn for BindMD.
import type { ReactNode } from 'react';

const Svg = ({ children, size = 16 }: { children: ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);

export const IconFile = () => (
  <Svg><path d="M4 1.5h5l3.5 3.5v9a.5.5 0 0 1-.5.5H4a.5.5 0 0 1-.5-.5V2a.5.5 0 0 1 .5-.5Z" /><path d="M9 1.5V5h3.5" /></Svg>
);
export const IconMarkdown = () => (
  <Svg><path d="M4 1.5h5l3.5 3.5v9a.5.5 0 0 1-.5.5H4a.5.5 0 0 1-.5-.5V2a.5.5 0 0 1 .5-.5Z" /><path d="M9 1.5V5h3.5" /><path d="M5.5 11.5v-3l1.25 1.5L8 8.5v3M10.5 8.5v3m-1-1 1 1 1-1" /></Svg>
);
export const IconImage = () => (
  <Svg><rect x="1.5" y="2.5" width="13" height="11" rx="1" /><circle cx="5.5" cy="6" r="1.2" /><path d="m2 12 4-4 3 3 2-2 3.5 3.5" /></Svg>
);
export const IconFolder = () => (
  <Svg><path d="M1.5 3.5a1 1 0 0 1 1-1h3.6l1.4 1.5h6a1 1 0 0 1 1 1v7.5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1Z" /></Svg>
);
export const IconChevron = ({ open }: { open: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"
    style={{ transform: open ? 'rotate(90deg)' : undefined, transition: 'transform 0.1s' }}>
    <path d="M6 4.5v7l4.5-3.5Z" />
  </svg>
);
export const IconGear = () => (
  <Svg>
    <circle cx="8" cy="8" r="2.2" />
    <path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1" />
    <circle cx="8" cy="8" r="4.6" />
  </Svg>
);
export const IconPdf = () => (
  <Svg><path d="M4 1.5h5l3.5 3.5v9a.5.5 0 0 1-.5.5H4a.5.5 0 0 1-.5-.5V2a.5.5 0 0 1 .5-.5Z" /><path d="M9 1.5V5h3.5M6 9.5h4M6 11.5h4M6 7.5h1.5" /></Svg>
);
export const IconPrint = () => (
  <Svg><path d="M4.5 5.5v-4h7v4" /><path d="M4.5 11.5h-2a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1h11a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-2" /><path d="M4.5 9.5h7v5h-7Z" /></Svg>
);
/** Printer crossed out (/): a document left out of the PDF (tree) */
export const IconPrintOff = () => (
  <Svg><path d="M4.5 5.5v-4h7v4" /><path d="M4.5 11.5h-2a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1h11a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-2" /><path d="M4.5 9.5h7v5h-7Z" /><path d="M14.5 1.5l-13 13" /></Svg>
);
export const IconReload = () => (
  <Svg><path d="M13.5 8A5.5 5.5 0 1 1 11.8 4" /><path d="M12 1.5V4.5H9" /></Svg>
);
export const IconUndo = () => <Svg><path d="M5.5 3 2.5 6l3 3" /><path d="M2.5 6h7a4 4 0 0 1 0 8H7" /></Svg>;
export const IconRedo = () => <Svg><path d="m10.5 3 3 3-3 3" /><path d="M13.5 6h-7a4 4 0 0 0 0 8H9" /></Svg>;
export const IconClose = () => <Svg><path d="m4 4 8 8M12 4l-8 8" /></Svg>;
export const IconAlert = () => (
  <Svg><path d="M8 1.8 14.6 13.5H1.4Z" /><path d="M8 6v3.5M8 11.4v.1" /></Svg>
);
export const IconCheck = () => <Svg><path d="m3 8.5 3 3 7-7" /></Svg>;
export const IconSave = () => (
  <Svg><path d="M2.5 2.5h9l2 2v9h-11Z" /><path d="M5 2.5v3.5h5V2.5M5 13.5V9.5h6v4" /></Svg>
);
export const IconNewFile = () => (
  <Svg><path d="M8.5 14.5H4a.5.5 0 0 1-.5-.5V2a.5.5 0 0 1 .5-.5h5l3.5 3.5v3.5" /><path d="M9 1.5V5h3.5" /><path d="M12 10.5v4M10 12.5h4" /></Svg>
);
export const IconNewFolder = () => (
  <Svg><path d="M8 13.5H2.5a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h3.6l1.4 1.5h6a1 1 0 0 1 1 1V8" /><path d="M12 9.5v4.5M9.75 11.75h4.5" /></Svg>
);
export const IconRename = () => (
  <Svg><path d="M10.5 2.5 13.5 5.5 6 13H3v-3Z" /><path d="m9 4 3 3" /></Svg>
);
/** Small arrow pointing left or right (tabs, panes) */
export const IconArrow = ({ dir }: { dir: 'left' | 'right' }) => (
  <Svg><path d={dir === 'left' ? 'M10 3.5 5.5 8l4.5 4.5' : 'M6 3.5 10.5 8 6 12.5'} /></Svg>
);

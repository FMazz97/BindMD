// Live preview: an iframe with the preview page served by the main process (bmd://app/assets/preview.html),
// fed with postMessage. See packages/core/assets/preview.js for the messages.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { PREVIEW_URL } from '../../shared/types';
import type { PreviewHeading } from './editor/sync';
import { useT } from './i18n';

/** Zoom steps of the + and - buttons */
const STEPS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];

export interface PreviewHandle {
  render(html: string, scrollTop?: number): void;
  scrollTo(top: number): void;
  reveal(frag: string): void;
  /** Height of the visible part of the page */
  viewportHeight(): number;
}

interface Props {
  dark: boolean;
  mono: boolean;
  pageWidth: number;
  /** 0 = fit to the width */
  zoom: number;
  onZoom: (zoom: number) => void;
  onLayout: (headings: PreviewHeading[], height: number) => void;
  onScroll: (top: number) => void;
  onOpen: (file: string, frag: string) => void;
  onExternal: (url: string) => void;
  /** A task box of the preview was clicked: index among the task boxes, new state */
  onTask: (index: number, checked: boolean) => void;
}

export const Preview = forwardRef<PreviewHandle, Props>(function Preview(props, ref) {
  const t = useT();
  const frame = useRef<HTMLIFrameElement>(null);
  const [shown, setShown] = useState(1);   // zoom in use, reported by the page
  const shownRef = useRef(1);
  const ready = useRef(false);
  const queue = useRef<unknown[]>([]);
  const cb = useRef(props);
  cb.current = props;

  const post = (m: unknown) => {
    if (!ready.current) { queue.current.push(m); return; }
    frame.current?.contentWindow?.postMessage(m, '*');
  };

  useImperativeHandle(ref, () => ({
    render: (html, scrollTop) => {
      // only the latest render matters while the page is loading
      queue.current = queue.current.filter((m) => (m as { type: string }).type !== 'render');
      post({ type: 'render', html, scrollTop });
    },
    scrollTo: (top) => post({ type: 'scrollTo', top }),
    reveal: (frag) => post({ type: 'reveal', frag }),
    viewportHeight: () => frame.current?.clientHeight ?? 0,
  }), []);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      const m = e.data ?? {};
      if (m.type === 'ready') {
        ready.current = true;
        frame.current?.contentWindow?.postMessage({ type: 'options', dark: cb.current.dark, mono: cb.current.mono, pageWidth: cb.current.pageWidth, zoom: cb.current.zoom }, '*');
        for (const q of queue.current) frame.current?.contentWindow?.postMessage(q, '*');
        queue.current = [];
      } else if (m.type === 'layout') cb.current.onLayout(m.headings, m.height);
      else if (m.type === 'scroll') cb.current.onScroll(m.top);
      else if (m.type === 'open') cb.current.onOpen(m.file, m.frag);
      else if (m.type === 'external') cb.current.onExternal(m.url);
      else if (m.type === 'task') cb.current.onTask(m.index, m.checked);
      else if (m.type === 'zoom') { shownRef.current = m.value; setShown(m.value); }
      // Ctrl + wheel, Ctrl + +/-/0 on the page
      else if (m.type === 'zoomStep') stepRef.current(m.dir);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    if (ready.current) post({ type: 'options', dark: props.dark, mono: props.mono, pageWidth: props.pageWidth, zoom: props.zoom });
  }, [props.dark, props.mono, props.pageWidth, props.zoom]);

  /** One zoom step bigger (1) or smaller (-1) from the zoom in use; 0 = back to fitting the room */
  const step = (dir: 1 | -1 | 0) => {
    if (dir === 0) { cb.current.onZoom(0); return; }
    const cur = cb.current.zoom || shownRef.current;
    const next = dir > 0 ? STEPS.find((s) => s > cur + 0.001) : [...STEPS].reverse().find((s) => s < cur - 0.001);
    if (next) cb.current.onZoom(next);
  };
  const stepRef = useRef(step);
  stepRef.current = step;

  return (
    <>
      <iframe ref={frame} className="preview-frame" src={PREVIEW_URL} title="preview" />
      <div className="zoom-bar">
        <button className="btn icon small" onClick={() => step(-1)} title={t('zoomOut')} disabled={(props.zoom || shown) <= STEPS[0] + 0.001}>−</button>
        <button className={`btn small zoom-value${props.zoom ? '' : ' auto'}`} onClick={() => props.onZoom(0)} title={t('zoomFit')}>
          {Math.round(shown * 100)}%
        </button>
        <button className="btn icon small" onClick={() => step(1)} title={t('zoomIn')} disabled={(props.zoom || shown) >= STEPS[STEPS.length - 1] - 0.001}>+</button>
      </div>
    </>
  );
});

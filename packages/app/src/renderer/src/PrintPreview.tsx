// Print preview (phase 4): the whole PDF made from the settings of the print panel, drawn with pdf.js. The pages are
// drawn when they come into view; "Save PDF…" saves this PDF without making it again.
import { useEffect, useRef, useState } from 'react';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { useT } from './i18n';
import { useRestoreFocus } from './restoreFocus';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const ZOOMS = [0.5, 0.67, 0.75, 0.9, 1, 1.25, 1.5, 2, 3];
/** CSS pixels per PDF point */
const PX = 96 / 72;

interface Props {
  pdf: Uint8Array;
  pages: number;
  name: string;
  onSave: () => void;
  onClose: () => void;
}

export function PrintPreview({ pdf, pages, name, onSave, onClose }: Props) {
  useRestoreFocus();
  const t = useT();
  const scroller = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<pdfjs.PDFDocumentProxy | null>(null);
  const [sizes, setSizes] = useState<{ w: number; h: number }[]>([]);
  /** 0 = fit the width of the window (at most 100%) */
  const [zoom, setZoom] = useState(0);
  const [fit, setFit] = useState(1);
  const [current, setCurrent] = useState(1);
  const [error, setError] = useState<string | null>(null);

  // load the PDF and the size of every page
  useEffect(() => {
    let dead = false;
    const task = pdfjs.getDocument({ data: pdf.slice(), verbosity: 0 });
    task.promise.then(async (d) => {
      const list: { w: number; h: number }[] = [];
      for (let i = 1; i <= d.numPages; i++) {
        const vp = (await d.getPage(i)).getViewport({ scale: 1 });
        list.push({ w: vp.width, h: vp.height });
      }
      if (dead) return;
      setSizes(list);
      setDoc(d);
    }).catch((e) => { if (!dead) setError(String((e as Error).message ?? e)); });
    return () => { dead = true; void task.destroy(); };
  }, [pdf]);

  // fitting: the widest page fills the width of the window, at most at 100%
  useEffect(() => {
    const el = scroller.current;
    if (!el || !sizes.length) return;
    const measure = () => {
      const widest = Math.max(...sizes.map((s) => s.w)) * PX;
      setFit(Math.max(0.25, Math.min(1, (el.clientWidth - 48) / widest)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [sizes]);

  const scale = zoom || fit;

  const step = (dir: 1 | -1 | 0) => {
    if (dir === 0) { setZoom(0); return; }
    const cur = zoom || fit;
    const next = dir > 0 ? ZOOMS.find((z) => z > cur + 0.001) : [...ZOOMS].reverse().find((z) => z < cur - 0.001);
    if (next) setZoom(next);
  };
  const stepRef = useRef(step);
  stepRef.current = step;

  // keys: Escape closes, Ctrl + +/-/0 zoom; Ctrl + wheel zoom
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
      if (!e.ctrlKey || e.altKey) return;
      const dir = e.key === '+' || e.key === '=' ? 1 : e.key === '-' ? -1 : e.key === '0' ? 0 : null;
      if (dir === null) return;
      e.preventDefault();
      stepRef.current(dir);
    };
    window.addEventListener('keydown', onKey);
    const el = scroller.current;
    let sum = 0;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      sum += e.deltaY;
      if (Math.abs(sum) < 50) return;
      stepRef.current(sum < 0 ? 1 : -1);
      sum = 0;
    };
    el?.addEventListener('wheel', onWheel, { passive: false });
    return () => { window.removeEventListener('keydown', onKey); el?.removeEventListener('wheel', onWheel); };
  }, [onClose]);

  // page shown in the toolbar: the one in the middle of the window
  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const mid = el.scrollTop + el.clientHeight / 2;
    let y = 16;
    for (let i = 0; i < sizes.length; i++) {
      y += sizes[i].h * PX * scale + 16;
      if (y > mid) { setCurrent(i + 1); return; }
    }
  };

  return (
    <div className="print-preview" role="dialog" aria-label={t('previewTitle')}>
      <div className="pv-bar">
        <span className="pv-title">{t('previewTitle')} · {name}</span>
        <span className="hint">{t('previewPages', pages || sizes.length)}{sizes.length ? ` · ${current} / ${sizes.length}` : ''}</span>
        <span className="spacer" />
        <button className="btn icon small" onClick={() => step(-1)} title={t('zoomOut')}>−</button>
        <button className={`btn small zoom-value${zoom ? '' : ' auto'}`} onClick={() => step(0)} title={t('zoomFit')}>{Math.round(scale * 100)}%</button>
        <button className="btn icon small" onClick={() => step(1)} title={t('zoomIn')}>+</button>
        <span className="sep" />
        <button className="btn primary" onClick={onSave} title={t('previewSaveTip')}>{t('previewSave')}</button>
        <button className="btn" onClick={onClose} title={`${t('previewClose')} (Esc)`}>{t('dismiss')}</button>
      </div>
      <div className="pv-pages" ref={scroller} onScroll={onScroll}>
        {error && <div className="input-error">{error}</div>}
        {doc && sizes.map((s, i) => <PdfPage key={i} doc={doc} index={i + 1} width={s.w * PX * scale} height={s.h * PX * scale} scale={scale} />)}
      </div>
    </div>
  );
}

/** One page: a sheet of its size, drawn when it comes near the view (and again when the zoom changes). */
function PdfPage({ doc, index, width, height, scale }: { doc: pdfjs.PDFDocumentProxy; index: number; width: number; height: number; scale: number }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: '600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let task: ReturnType<pdfjs.PDFPageProxy['render']> | null = null;
    let dead = false;
    void doc.getPage(index).then((page) => {
      const c = canvas.current;
      if (dead || !c) return;
      const ratio = window.devicePixelRatio || 1;
      const vp = page.getViewport({ scale: scale * PX * ratio });
      c.width = Math.floor(vp.width);
      c.height = Math.floor(vp.height);
      task = page.render({ canvas: c, viewport: vp });
      task.promise.catch(() => { /* cancelled */ });
    });
    return () => { dead = true; task?.cancel(); };
  }, [visible, doc, index, scale]);

  return (
    <div ref={box} className="pv-page" style={{ width, height }}>
      {visible && <canvas ref={canvas} style={{ width, height }} />}
    </div>
  );
}

// "Image" dialog: file (Browse… or typed), alternative text, position, size; shows the text it will write. An image
// outside the project can be copied next to the document (the preview only shows files of the project).
import { useEffect, useRef, useState } from 'react';
import type { ImagePick } from '../../shared/types';
import { imageMarkup, type ImageAlign, type ImageSpec } from './editor/images';
import { useT } from './i18n';
import { useRestoreFocus } from './restoreFocus';

export interface ImageRequest {
  /** Document the image goes in (path from the root) */
  file: string;
  initial: ImageSpec;
  /** An image of the text being edited */
  editing: boolean;
}

const api = window.bindmd;
const WHOLE = /^[1-9]\d{0,4}$/;

export function ImageDialog({ req, onSubmit, onClose }: { req: ImageRequest; onSubmit: (spec: ImageSpec) => void; onClose: () => void }) {
  useRestoreFocus();
  const t = useT();
  const init = req.initial;
  const [src, setSrc] = useState(init.src);
  const [alt, setAlt] = useState(init.alt);
  const [align, setAlign] = useState<ImageAlign>(init.align);
  const [width, setWidth] = useState(init.width.replace(/%$/, ''));
  const [unit, setUnit] = useState<'px' | '%'>(init.width.endsWith('%') ? '%' : 'px');
  const [height, setHeight] = useState(init.height);
  const [caption, setCaption] = useState(init.caption);
  const [picked, setPicked] = useState<ImagePick | null>(null);
  const [copy, setCopy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const srcInput = useRef<HTMLInputElement>(null);

  useEffect(() => { srcInput.current?.focus(); }, []);

  const sizeOk = (!width || (WHOLE.test(width) && (unit === 'px' || Number(width) <= 100))) && (!height || WHOLE.test(height));
  const spec: ImageSpec = { src: src.trim(), alt, align, width: width ? width + (unit === '%' ? '%' : '') : '', height, caption };
  const outside = picked && !picked.inside && picked.src === src.trim() ? picked : null;

  const browse = async () => {
    const p = await api.pickImage(req.file);
    if (!p) return;
    setPicked(p);
    setSrc(p.src);
    setError(null);
  };

  const ok = async () => {
    if (!spec.src || !sizeOk || busy) return;
    let final = spec;
    if (outside && copy) {
      setBusy(true);
      try {
        final = { ...spec, src: (await api.copyImage(req.file, outside.abs)).src };
      } catch (e) {
        setBusy(false);
        setError((e as Error).message);
        return;
      }
    }
    onSubmit(final);
    onClose();
  };

  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
    if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT' && (e.target as HTMLInputElement).type !== 'checkbox') void ok();
  };

  return (
    <div className="backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dialog wide image-dialog" role="dialog" aria-label={t(req.editing ? 'imgEditTitle' : 'imgTitle')} onKeyDown={key}>
        <div className="dialog-head">{t(req.editing ? 'imgEditTitle' : 'imgTitle')}</div>
        <div className="dialog-body">
          <div className="field top">
            <span>{t('imgFile')}</span>
            <div>
              <div className="row">
                <input ref={srcInput} className="text-input" value={src} spellCheck={false}
                  onChange={(e) => { setSrc(e.target.value); setError(null); }} />
                <button className="btn" onClick={() => void browse()}>{t('imgBrowse')}</button>
              </div>
              <div className="hint">
                {t('imgFileHint')}
                {picked?.width && picked.src === src.trim() ? ` · ${t('imgOriginal', picked.width, picked.height!)}` : ''}
              </div>
              {outside && (
                <div className="img-outside">
                  <div>{t('imgOutside')}</div>
                  <label className="check"><input type="checkbox" checked={copy} onChange={(e) => setCopy(e.target.checked)} />{t('imgCopy')}</label>
                </div>
              )}
            </div>
          </div>
          <label className="field top">
            <span>{t('imgAlt')}</span>
            <div>
              <input className="text-input" value={alt} onChange={(e) => setAlt(e.target.value)} />
              <div className="hint">{t('imgAltHint')}</div>
            </div>
          </label>
          <label className="field top">
            <span>{t('imgCaption')}</span>
            <div>
              <input className="text-input" value={caption} onChange={(e) => setCaption(e.target.value)} />
              <div className="hint">{t('imgCaptionHint')}</div>
            </div>
          </label>
          <div className="field">
            <span>{t('imgAlign')}</span>
            <div className="segmented" role="radiogroup">
              {(['left', 'center', 'right'] as const).map((a) => (
                <button key={a} role="radio" aria-checked={align === a} className={`btn small${align === a ? ' pressed' : ''}`} onClick={() => setAlign(a)}>
                  {t(a === 'left' ? 'imgLeft' : a === 'center' ? 'imgCenter' : 'imgRight')}
                </button>
              ))}
            </div>
          </div>
          <div className="field top">
            <span>{t('imgSize')}</span>
            <div>
              <div className="row sizes">
                <span>{t('imgWidth')}</span>
                <input className="text-input num" value={width} inputMode="numeric" onChange={(e) => setWidth(e.target.value.trim())} />
                <select value={unit} onChange={(e) => setUnit(e.target.value as 'px' | '%')}>
                  <option value="px">px</option>
                  <option value="%">%</option>
                </select>
                <span>{t('imgHeight')}</span>
                <input className="text-input num" value={height} inputMode="numeric" onChange={(e) => setHeight(e.target.value.trim())} />
                <span>px</span>
              </div>
              <div className={sizeOk ? 'hint' : 'input-error'}>{sizeOk ? t('imgSizeHint') : t('imgBadSize')}</div>
            </div>
          </div>
          {spec.src && (
            <div className="field top">
              <span>{t('imgCode')}</span>
              <pre className="img-code">{imageMarkup(spec).text}</pre>
            </div>
          )}
          {error && <div className="input-error">{error}</div>}
        </div>
        <div className="dialog-actions">
          <button className="btn" onClick={onClose}>{t('cancel')}</button>
          <button className="btn primary" onClick={() => void ok()} disabled={!spec.src || !sizeOk || busy}>{t(req.editing ? 'imgApply' : 'imgInsert')}</button>
        </div>
      </div>
    </div>
  );
}

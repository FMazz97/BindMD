// bmd:// protocol, used by the interface and the live preview:
//   bmd://workspace/<id>/<path>   files of an open workspace (images in the tree and in the preview); only inside its root
//   bmd://app/assets/<file>  bundled assets (preview page, CSS, scripts)
//   bmd://app/fonts/<file>   bundled fonts
//   bmd://app/fonts.css      @font-face rules pointing to bmd://app/fonts/
import { net, protocol } from 'electron';
import { isAbsolute, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fontFaceCss } from '@bindmd/core';
import { resolveResources } from './resources.js';
import { isOpen, projectOf } from './workspace.js';

export const SCHEME = 'bmd';

/** Content Security Policy of the preview page: no scripts except our own, images also from the web. */
const PREVIEW_CSP = [
  "default-src 'none'",
  "script-src bmd://app",
  "style-src bmd://app 'unsafe-inline'",
  "font-src bmd://app",
  'img-src bmd: data: https: http:',
  "media-src bmd: https: http:",
].join('; ');

/** Must run before the app is ready. */
export function registerSchemes() {
  protocol.registerSchemesAsPrivileged([
    { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
  ]);
}

/** Serves `rel` from `base`, refusing paths that leave it. */
async function serveFrom(base: string, rel: string, headers: Record<string, string> = {}): Promise<Response> {
  const file = resolve(base, rel);
  const r = relative(base, file);
  if (!r || r.startsWith('..') || isAbsolute(r)) return new Response(null, { status: 403 });
  try {
    const res = await net.fetch(pathToFileURL(file).href);
    if (!Object.keys(headers).length) return res;
    const h = new Headers(res.headers);
    for (const [k, v] of Object.entries(headers)) h.set(k, v);
    return new Response(res.body, { status: res.status, headers: h });
  } catch {
    return new Response(null, { status: 404 });
  }
}

export function handleProtocol() {
  protocol.handle(SCHEME, async (req) => {
    const url = new URL(req.url);
    const path = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
    if (url.hostname === 'workspace') {
      const [, id, rest] = /^(\d+)\/(.*)$/s.exec(path) ?? [];
      if (!id || !isOpen(Number(id))) return new Response(null, { status: 404 });
      return serveFrom(projectOf(Number(id)).root, rest);
    }
    if (url.hostname === 'app') {
      const res = resolveResources();
      if (path === 'fonts.css') {
        const css = fontFaceCss(res, (file) => `bmd://app/fonts/${encodeURIComponent(file)}`);
        return new Response(css, { headers: { 'content-type': 'text/css; charset=utf-8' } });
      }
      if (path.startsWith('fonts/')) return serveFrom(res.fontsDir, path.slice(6));
      if (path.startsWith('assets/')) {
        const csp: Record<string, string> = path.endsWith('.html') ? { 'content-security-policy': PREVIEW_CSP } : {};
        return serveFrom(res.assetsDir, path.slice(7), csp);
      }
    }
    return new Response(null, { status: 404 });
  });
}

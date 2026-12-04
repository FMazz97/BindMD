// bmd://workspace/<path> serves files of the open workspace to the interface (images now, live preview later).
// Only files inside the workspace root are served.
import { net, protocol } from 'electron';
import { isAbsolute, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { currentProject } from './workspace.js';

export const SCHEME = 'bmd';

/** Must run before the app is ready. */
export function registerSchemes() {
  protocol.registerSchemesAsPrivileged([
    { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
  ]);
}

export function handleProtocol() {
  protocol.handle(SCHEME, async (req) => {
    const url = new URL(req.url);
    const project = currentProject();
    if (url.hostname !== 'workspace' || !project) return new Response(null, { status: 404 });
    const rel = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
    const file = resolve(project.root, rel);
    const inside = relative(project.root, file);
    if (!inside || inside.startsWith('..') || isAbsolute(inside)) return new Response(null, { status: 403 });
    try {
      return await net.fetch(pathToFileURL(file).href);
    } catch {
      return new Response(null, { status: 404 });
    }
  });
}

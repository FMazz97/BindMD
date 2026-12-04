// Locations of the bundled resources: from the repository in development, from the installation when packaged.
import { app } from 'electron';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Resources } from '@bindmd/core';

export function resolveResources(): Resources {
  const exe = process.platform === 'win32' ? 'pandoc.exe' : 'pandoc';
  const platform = `${process.platform}-${process.arch}`;
  if (app.isPackaged) {
    const base = process.resourcesPath;
    return {
      assetsDir: join(base, 'assets'),
      fontsDir: join(base, 'fonts'),
      pandocPath: join(base, 'pandoc', exe),
    };
  }
  const repo = resolve(app.getAppPath(), '..', '..');
  const res: Resources = {
    assetsDir: join(repo, 'packages', 'core', 'assets'),
    fontsDir: join(repo, 'resources', 'fonts'),
    pandocPath: join(repo, 'resources', 'pandoc', platform, exe),
  };
  if (!existsSync(res.pandocPath)) {
    throw new Error(`Pandoc not found in ${res.pandocPath}: run "npm run fetch-resources" in the repository root`);
  }
  return res;
}

import { resolve } from 'node:path';
import { defineConfig } from 'electron-vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  main: {
    // @bindmd/core is TypeScript source in the workspace: bundle it; other dependencies stay in node_modules
    build: { externalizeDeps: { exclude: ['@bindmd/core'] } },
  },
  preload: {
    build: {
      externalizeDeps: { exclude: ['@bindmd/core'] },
      rollupOptions: { output: { format: 'cjs', entryFileNames: '[name].cjs' } },
    },
  },
  renderer: {
    root: resolve(__dirname, 'src/renderer'),
    build: { rollupOptions: { input: resolve(__dirname, 'src/renderer/index.html') } },
    plugins: [react()],
  },
});

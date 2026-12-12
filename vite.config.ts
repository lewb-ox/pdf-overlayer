import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { offlineServiceWorker } from './vite-plugins/offline';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  // The Electron build loads the app from file://, so assets are relative by default, which also
  // works from any folder on a web server. VITE_BASE sets a fixed path instead, for example '/overlayer/'.
  base: process.env.VITE_BASE || './',
  // The app shows this in its help dialog, so people can tell which version they are running.
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [react(), offlineServiceWorker()],
  build: {
    rollupOptions: {
      output: {
        // PDF.js ships its worker as .mjs. Many web servers (Apache user folders among them) send
        // .mjs with a non-JavaScript type, and browsers then refuse to load the worker, so every
        // emitted file keeps a .js name that any server sends as JavaScript.
        assetFileNames: (asset) =>
          asset.names.some((name) => name.endsWith('.mjs')) ? 'assets/[name]-[hash].js' : 'assets/[name]-[hash][extname]',
        // Keep the two PDF libraries in their own long-lived chunks. They download in
        // parallel after the editor shell, and stay cached across app updates.
        manualChunks(id) {
          // React and Rollup's CommonJS helpers load with the shell. Naming the helpers
          // stops Rollup from parking them in a PDF chunk the shell would then preload.
          if (id.includes('commonjsHelpers') || /\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react';
          if (id.includes('/node_modules/pdfjs-dist/')) return 'pdfjs';
          if (id.includes('/node_modules/@pdf-lib/fontkit/')) return 'fontkit';
          if (id.includes('/node_modules/pdf-lib/') || id.includes('/node_modules/@pdf-lib/')) return 'pdf-lib';
        },
      },
    },
  },
  test: { include: ['tests/**/*.test.ts'] },
});

import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { offlineServiceWorker } from './vite-plugins/offline';

export default defineConfig({
  // The Electron build loads the app from file://, so assets are relative by default, which also
  // works from any folder on a web server. VITE_BASE sets a fixed path instead, for example '/overlayer/'.
  base: process.env.VITE_BASE || './',
  plugins: [react(), offlineServiceWorker()],
  build: {
    rollupOptions: {
      output: {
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

import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  timeout: 45000,
  use: {
    baseURL: 'http://127.0.0.1:5173',
    channel: 'chrome',
    colorScheme: 'light',
    viewport: { width: 1440, height: 1000 },
    trace: 'retain-on-failure',
  },
  webServer: [{
    command: 'npm start -- --port 5173 --strictPort',
    url: 'http://127.0.0.1:5173',
    reuseExistingServer: !process.env.CI,
  }, {
    // The production build, for the offline (service worker) test. Built fresh so it matches the source.
    command: 'npx vite build --outDir tmp/e2e-dist --emptyOutDir && npx vite preview --host 127.0.0.1 --port 4173 --strictPort --outDir tmp/e2e-dist',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
    timeout: 120000,
  }],
});

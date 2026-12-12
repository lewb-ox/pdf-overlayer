import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

/**
 * Emits `sw.js`, a service worker that stores every file of the build so the hosted
 * app keeps working without a connection. The worker's cache name is a hash of the
 * file list, so each deploy gets a fresh cache and old ones are cleared on activation.
 */
export function offlineServiceWorker(): Plugin {
  const template = readFileSync(fileURLToPath(new URL('./service-worker.js', import.meta.url)), 'utf8');
  return {
    name: 'pdf-overlayer-offline',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = ['./', ...Object.keys(bundle).filter(name => !name.endsWith('.map')).sort().map(name => `./${name}`), './favicon.svg', './manifest.webmanifest'];
      const version = createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 12);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: template.replace('self.__PRECACHE__', JSON.stringify(files)).replace('self.__VERSION__', JSON.stringify(version)),
      });
    },
  };
}

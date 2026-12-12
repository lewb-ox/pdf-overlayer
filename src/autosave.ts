import type { EditorState } from './model';

/**
 * Keeps a copy of the open plan in this browser's IndexedDB so work survives a refresh,
 * a crash or a closed window. The PDF is written only when a different plan is opened;
 * the much smaller editor state is written after each change.
 */
const DB_NAME = 'pdf-overlayer';
const STORE = 'autosave';
const PDF_KEY = 'pdf', STATE_KEY = 'state';

export interface AutosavedPdf { filename: string; bytes: Uint8Array; id: string }
export interface AutosavedState { id: string; state: EditorState; savedAt: string }
export interface Autosave { filename: string; bytes: Uint8Array; state: EditorState; savedAt: string }

let opening: Promise<IDBDatabase> | undefined;
function database(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('Browser storage is unavailable.'));
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open browser storage.'));
    request.onblocked = () => reject(new Error('Browser storage is in use by another window.'));
  }).catch(error => { opening = undefined; throw error; });
  return opening;
}
async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await database();
  return new Promise<T | undefined>((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const request = work(transaction.objectStore(STORE));
    transaction.oncomplete = () => resolve(request ? request.result : undefined);
    transaction.onerror = () => reject(transaction.error ?? new Error('Browser storage failed.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('Browser storage was full or unavailable.'));
  });
}

/**
 * Stores the editor state, and with it the PDF when a different plan has been opened,
 * in one transaction so the two never disagree. `id` ties the state to its PDF.
 */
export function autosave(entry: AutosavedState, pdf?: AutosavedPdf) {
  return run('readwrite', store => { if (pdf) store.put(pdf, PDF_KEY); store.put(entry, STATE_KEY); });
}
export function clearAutosave() {
  return run('readwrite', store => { store.clear(); });
}

/** The last autosaved plan, or null when there is nothing usable to restore. */
export async function readAutosave(): Promise<Autosave | null> {
  const [pdf, entry] = await Promise.all([
    run<AutosavedPdf>('readonly', store => store.get(PDF_KEY)),
    run<AutosavedState>('readonly', store => store.get(STATE_KEY)),
  ]);
  if (!pdf || !entry || pdf.id !== entry.id || !(pdf.bytes instanceof Uint8Array) || typeof pdf.filename !== 'string') return null;
  return { filename: pdf.filename, bytes: pdf.bytes, state: entry.state, savedAt: entry.savedAt };
}

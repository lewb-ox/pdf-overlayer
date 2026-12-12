import { readSymbolPack, type SymbolPack } from './symbols';
import { DEFAULT_SYMBOL_PACK_URL } from './config';

/**
 * Keeps loaded symbol packs in this browser, apart from the autosaved plan, so they
 * stay available for every project until the user removes them.
 */
const DB_NAME = 'pdf-overlayer-symbols', STORE = 'packs';
let opening: Promise<IDBDatabase> | undefined;
function database(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('Browser storage is unavailable.'));
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open browser storage.'));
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

export const saveSymbolPack = (pack: SymbolPack) => run('readwrite', store => { store.put(JSON.stringify(pack), pack.id); });
export const removeSymbolPack = (id: string) => run('readwrite', store => { store.delete(id); });
/** Every stored pack that still reads correctly, sorted by name. */
export async function readSymbolPacks(): Promise<SymbolPack[]> {
  const stored = await run<string[]>('readonly', store => store.getAll()) ?? [];
  const packs: SymbolPack[] = [];
  for (const text of stored) { try { packs.push(readSymbolPack(text)); } catch { /* skip packs this version cannot read */ } }
  return packs.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Loads the organisation's default symbol pack, when one is configured, and keeps it in this browser.
 * Returns the pack, or null when none is configured. Throws if it is configured but can't be read.
 */
export async function loadDefaultSymbolPack(url = DEFAULT_SYMBOL_PACK_URL): Promise<SymbolPack | null> {
  if (!url) return null;
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`The organisation's symbol pack could not be loaded (${response.status}).`);
  const text = await response.text();
  if (text.length > 5_000_000) throw new Error("The organisation's symbol pack is too large.");
  const pack = readSymbolPack(text);
  await saveSymbolPack(pack).catch(() => undefined);
  return pack;
}

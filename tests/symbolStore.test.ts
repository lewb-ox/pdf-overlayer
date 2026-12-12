import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadDefaultSymbolPack } from '../src/symbolStore';

const fixture = readFileSync(new URL('./fixtures/test.symbols.json', import.meta.url), 'utf8');
afterEach(() => vi.unstubAllGlobals());

describe('default symbol pack', () => {
  it('does nothing when no URL is configured', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    expect(await loadDefaultSymbolPack('')).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
  it('loads and reads the configured pack, even where browser storage is unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(fixture)));
    const pack = await loadDefaultSymbolPack('/symbols/org.symbols.json');
    expect(pack?.symbols.length).toBeGreaterThan(0);
    expect(fetch).toHaveBeenCalledWith('/symbols/org.symbols.json', { cache: 'no-cache' });
  });
  it('explains a missing pack', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
    await expect(loadDefaultSymbolPack('/missing.json')).rejects.toThrow(/could not be loaded \(404\)/);
  });
});

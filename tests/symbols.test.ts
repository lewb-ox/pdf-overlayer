import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { emptyState, legendLayout, projectVersion, validateProject, type Matrix } from '../src/model';
import { attributeLayout, commandsToPath, commandsToPolylines, MM, parseSymbolPath, placeSymbol, readSymbolPack, symbolKey, validSymbol } from '../src/symbols';
import { pointAttributes } from '../src/points';

const packText = readFileSync('tests/fixtures/test.symbols.json', 'utf8');
const info = { width: 1190, height: 842, transform: [1, 0, 0, -1, 0, 842] as Matrix };
const file = (version: number, state: unknown) => ({ format: 'pdf-overlayer', version, filename: 'Plan.pdf', pdf: '', state });

describe('symbol packs', () => {
  it('reads a valid pack and explains what is wrong with a bad one', () => {
    const pack = readSymbolPack(packText);
    expect(pack.symbols.map(s => s.code)).toEqual(['RG', 'WG', 'HK']);
    const bad = (change: (p: Record<string, unknown>) => void) => { const p = JSON.parse(packText); change(p); return () => readSymbolPack(JSON.stringify(p)); };
    expect(() => readSymbolPack('not json')).toThrow(/not a symbol pack/);
    expect(bad(p => { p.format = 'other'; })).toThrow(/not a PDF Overlayer symbol pack/);
    expect(bad(p => { p.version = 2; })).toThrow(/newer version/);
    expect(bad(p => { (p.symbols as { category: string }[])[0].category = 'nope'; })).toThrow(/unknown category/);
    expect(bad(p => { (p.symbols as { id: string }[])[1].id = 'ring'; })).toThrow(/used twice/);
    expect(bad(p => { (p.symbols as { shapes: unknown[] }[])[0].shapes = [{ kind: 'path', d: 'M 0 0 A 1 1 0 0 1 2 2' }]; })).toThrow(/invalid/);
  });

  it('accepts only absolute M, L, Q, C and Z path commands', () => {
    expect(parseSymbolPath('M 0 0 L 1 1 Q 2 2 3 3 C 1 1 2 2 3 3 Z')).toHaveLength(5);
    expect(parseSymbolPath('M0,0 1,1 2,2')).toHaveLength(3);
    for (const bad of ['L 0 0', 'M 0 0 l 1 1', 'M 0 0 A 1 1 0 0 1 2 2', 'M 0', 'M 0 0 L 9999 0', 'M 0 0 <script>']) expect(parseSymbolPath(bad)).toBeNull();
    expect(validSymbol({ id: 'x', name: 'X', code: 'X', category: 'c', shapes: [{ kind: 'text', x: 0, y: 0, size: 3, text: 'way too long text' }] })).toBe(false);
  });

  it('places symbols at printed size, rotated about the insertion point, with text upright', () => {
    const pack = readSymbolPack(packText);
    const wedge = placeSymbol(pack.symbols[1], { position: { x: 100, y: 100 }, rotation: 90, size: 2 });
    const [first] = wedge.paths[0].commands as { to: { x: number; y: number } }[];
    // (3, -3) mm turned 90° clockwise on screen is (3, 3) mm, at twice the size.
    expect(first.to.x).toBeCloseTo(100 + 3 * MM * 2);
    expect(first.to.y).toBeCloseTo(100 + 3 * MM * 2);
    expect(wedge.paths[0].fill).toBe(true);
    const ring = placeSymbol(pack.symbols[0], { position: { x: 0, y: 0 } });
    expect(ring.texts[0]).toMatchObject({ text: 'R', anchor: 'middle' });
    expect(ring.texts[0].size).toBeCloseTo(4 * MM);
    expect(commandsToPath(ring.paths[0].commands)).toMatch(/^M [\d.]+ 0 C /);
    const hook = placeSymbol(pack.symbols[2], { position: { x: 0, y: 0 } });
    const lines = commandsToPolylines(hook.paths[0].commands, 4);
    expect(lines).toHaveLength(1);
    expect(lines[0].points).toHaveLength(2 + 4 + 1);
  });

  it('lays out attribute text round the symbol, with quantity in the reference slot', () => {
    const texts = attributeLayout(pointAttributes({ quantity: 3, attributes: { mount: 'W300', tech: 'C' } }), { position: { x: 0, y: 0 } });
    expect(texts.map(t => t.text)).toEqual(['W300', 'C', '×3']);
    expect(texts[0].y).toBeLessThan(texts[1].y);
    expect(texts.every(t => t.x > 0)).toBe(true);
    expect(pointAttributes({ quantity: 2, attributes: { ref: 'A3' } }).ref).toBe('A3');
  });
});

describe('symbols in projects', () => {
  const pack = readSymbolPack(packText);
  const key = symbolKey(pack, pack.symbols[0]);
  const state = () => ({
    ...emptyState(),
    symbols: { [key]: pack.symbols[0] },
    pointTypes: [{ id: 'ring', code: 'RG', label: 'Ring', color: '#2563EB', symbolId: key }],
    points: [{ id: 'p', page: 0, typeId: 'ring', position: { x: 10, y: 10 }, quantity: 1, rotation: 90, size: 1.5, attributes: { mount: 'C' } }],
  });

  it('needs file version 5 and checks every symbol field', () => {
    expect(projectVersion(state())).toBe(5);
    expect(validateProject(file(5, state())).state.symbols![key].name).toBe('Ring');
    expect(() => validateProject(file(4, state()))).toThrow();
    for (const change of [
      (s: ReturnType<typeof state>) => { s.pointTypes[0].symbolId = 'missing'; },
      (s: ReturnType<typeof state>) => { s.points[0].size = 20; },
      (s: ReturnType<typeof state>) => { s.points[0].rotation = Number.NaN; },
      (s: ReturnType<typeof state>) => { (s.points[0].attributes as Record<string, string>).colour = 'red'; },
      (s: ReturnType<typeof state>) => { s.points[0].attributes = { mount: 'TOO LONG TEXT' }; },
      (s: ReturnType<typeof state>) => { (s.symbols[key] as { shapes: unknown[] }).shapes = []; },
    ]) { const s = state(); change(s); expect(() => validateProject(file(5, s))).toThrow(); }
    // A plain point with no symbol extras still saves as version 2.
    expect(projectVersion({ ...emptyState(), points: [{ id: 'p', page: 0, typeId: 'data', position: { x: 0, y: 0 }, quantity: 1 }] })).toBe(2);
  });

  it('draws the symbol in the legend instead of a code badge', () => {
    const layout = legendLayout(info, state(), 0, 'Plan');
    expect(layout.items.some(item => item.type === 'symbol' && item.symbol.id === 'ring' && item.color === '#2563EB')).toBe(true);
    expect(layout.items.some(item => item.type === 'badge')).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { emptyState, type Matrix } from '../src/model';
import { layerName, nearestAci, overlayDxf } from '../src/dxfExport';
import { scaleFromRatio } from '../src/measure';

const info = { width: 1190.55, height: 841.89, transform: [1, 0, 0, -1, 0, 841.89] as Matrix };
const state = () => {
  const s = emptyState();
  s.overlays = [{ id: 'r', page: 0, number: 1, name: 'Hall', categoryId: s.categories[0].id, vertices: [{ x: 72, y: 72 }, { x: 144, y: 72 }, { x: 144, y: 144, control: { x: 160, y: 108 } }, { x: 72, y: 144 }] }];
  s.routes = [{ id: 'a', page: 0, typeId: 'tray', vertices: [{ x: 0, y: 841.89 }, { x: 72, y: 841.89 }] }];
  s.points = [{ id: 'p', page: 0, typeId: 'data', position: { x: 100, y: 100 }, quantity: 2 }];
  s.callouts = [{ id: 'c', page: 0, target: { x: 300, y: 300 }, box: { x: 400, y: 200 }, text: 'Café riser' }];
  s.clouds = [{ id: 'k', page: 0, x: 500, y: 500, width: 100, height: 60, revision: 'B' }];
  return s;
};
const pairs = (dxf: string) => { const lines = dxf.split('\r\n'); const out: [string, string][] = []; for (let i = 0; i + 1 < lines.length; i += 2) out.push([lines[i], lines[i + 1]]); return out; };

describe('DXF export', () => {
  it('writes every overlay kind on its own layer, with tables for layers and dashed routes', () => {
    const dxf = overlayDxf(state(), [info], 0, { units: 'sheet-mm', origin: { x: 0, y: 0 } });
    mkdirSync('tmp', { recursive: true }); writeFileSync('tmp/test-overlays.dxf', dxf);
    expect(dxf.startsWith('0\r\nSECTION\r\n2\r\nHEADER\r\n9\r\n$ACADVER\r\n1\r\nAC1009')).toBe(true);
    expect(dxf.endsWith('0\r\nEOF\r\n')).toBe(true);
    const codes = pairs(dxf);
    const entities = codes.filter(([c]) => c === '0').map(([, v]) => v);
    expect(entities.filter(e => e === 'POLYLINE')).toHaveLength(1 + 1 + 2 + 2); // room, route, callout arrow and box, cloud and tag
    expect(entities.filter(e => e === 'TEXT').length).toBeGreaterThanOrEqual(4);
    const layers = codes.filter(([c], i) => c === '2' && codes[i - 1]?.[1] === 'LAYER').map(([, v]) => v);
    expect(layers).toEqual(expect.arrayContaining(['PDFO-ROOM-AV1', 'PDFO-ROUTE-CABLE_TRAY', 'PDFO-POINT-D', 'PDFO-CALLOUTS', 'PDFO-REVISION-CLOUDS']));
    expect(dxf).toContain('PDFO-CABLE_TRAY');
    expect(dxf).toContain('Caf\\U+00E9 riser');
    expect(dxf).toContain('\r\n1\r\nD×2\r\n'.replace('×', '\\U+00D7'));
  });

  it('maps page points to sheet or real-world units with y up', () => {
    const s = state();
    const first = (dxf: string) => { const c = pairs(dxf); const v = c.findIndex(([code, value]) => code === '0' && value === 'VERTEX'); return c.slice(v, v + 6).filter(([code]) => code === '10' || code === '20').map(([, value]) => Number(value)); };
    // The route's first vertex is the page's lower-left corner.
    s.overlays = []; s.points = []; s.callouts = []; s.clouds = [];
    expect(first(overlayDxf(s, [info], 0, { units: 'sheet-mm', origin: { x: -5, y: -5 } }))).toEqual([-5, -5]);
    s.routes![0].vertices[0] = { x: 72, y: 841.89 - 72 };
    expect(first(overlayDxf(s, [info], 0, { units: 'sheet-in', origin: { x: 0, y: 0 } }))).toEqual([1, 1]);
    expect(() => overlayDxf(s, [info], 0, { units: 'real-mm', origin: { x: 0, y: 0 } })).toThrow(/page scale/);
    s.scales = { 0: scaleFromRatio(100) };
    expect(first(overlayDxf(s, [info], 0, { units: 'real-mm', origin: { x: 0, y: 0 } }))[0]).toBeCloseTo(2540);
  });

  it('names layers and colours the way AutoCAD expects', () => {
    expect(layerName('PDFO-ROOM', 'Meeting room / AV')).toBe('PDFO-ROOM-MEETING_ROOM_AV');
    expect(layerName('PDFO-ROOM', '会議室')).toBe('PDFO-ROOM');
    expect(layerName('PDFO-ROOM', 'x'.repeat(40))).toHaveLength(31);
    expect(nearestAci('#FF0000')).toBe(1);
    expect(nearestAci('#0000FF')).toBe(5);
    expect(nearestAci('#000000')).not.toBe(7);
  });

  it('refuses an empty page', () => {
    expect(() => overlayDxf(emptyState(), [info], 0, { units: 'sheet-mm', origin: { x: 0, y: 0 } })).toThrow(/nothing to export/);
  });
});

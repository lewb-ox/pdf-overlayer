import { describe, expect, it } from 'vitest';
import { dwgOverlays, dwgPages } from '../src/dwgExport';
import { emptyState, type EditorState, type PageInfo } from '../src/model';

const a3: PageInfo = { width: 1190.55, height: 841.89, transform: [1, 0, 0, -1, 0, 841.89] };
function state(): EditorState {
  const base = emptyState();
  return { ...base, overlays: [
    { id: 'a', page: 0, name: 'Seminar', categoryId: 'teaching', vertices: [{ x: 0, y: 841.89 }, { x: 72, y: 841.89 }, { x: 72, y: 769.89, control: { x: 90, y: 805.89 } }] },
    { id: 'b', page: 1, name: 'Hidden', categoryId: 'meeting', hidden: true, vertices: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }] },
  ] };
}

describe('DWG overlay export', () => {
  it('maps page points to paper-space units with y up and the sheet origin applied', () => {
    const [room, ...rest] = dwgOverlays(state(), [a3, a3], { unit: 'mm', origin: { x: -5, y: 10 }, layouts: { 0: ' A3 Plan ' } });
    expect(rest).toEqual([]);
    expect(room).toMatchObject({ layout: 'A3 Plan', name: 'Seminar', color: '#399b88', opacity: 0.3 });
    expect(room.vertices).toEqual([
      { x: -5, y: 10 }, { x: 20.4, y: 10 }, { x: 20.4, y: 35.4, control: { x: 26.75, y: 22.7 } },
    ]);
  });
  it('supports inches and skips hidden rooms', () => {
    expect(dwgPages(state())).toEqual([0]);
    const [room] = dwgOverlays(state(), [a3, a3], { unit: 'in', origin: { x: 0, y: 0 }, layouts: { 0: 'Layout1' } });
    expect(room.vertices[1]).toEqual({ x: 1, y: 0 });
  });
  it('requires a layout name and a numeric origin', () => {
    expect(() => dwgOverlays(state(), [a3], { unit: 'mm', origin: { x: 0, y: 0 }, layouts: { 0: ' ' } })).toThrow(/layout name for page 1/);
    expect(() => dwgOverlays(state(), [a3], { unit: 'mm', origin: { x: NaN, y: 0 }, layouts: { 0: 'L' } })).toThrow(/origin/);
  });
});

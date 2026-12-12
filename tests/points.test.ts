import { describe, expect, it } from 'vitest';
import { emptyState, legendLayout, validateProject, type Matrix } from '../src/model';
import { DEFAULT_POINT_TYPES, pointBadgeText, pointCounts, roundedRect } from '../src/points';

const info = { width: 1190, height: 842, transform: [1, 0, 0, -1, 0, 842] as Matrix };
const file = (version: number, state: unknown) => ({ format: 'pdf-overlayer', version, filename: 'Plan.pdf', pdf: '', state });
const point = (id: string, typeId: string, page = 0, quantity = 1) => ({ id, page, typeId, position: { x: 10, y: 10 }, quantity });

describe('placed points', () => {
  it('totals points by type for one page, in type order', () => {
    const points = [point('a', 'data', 0, 2), point('b', 'floor-box'), point('c', 'data'), point('d', 'data', 1)];
    expect(pointCounts(points, DEFAULT_POINT_TYPES, 0).map(({ type, count }) => [type.code, count])).toEqual([['FB', 1], ['D', 3]]);
    expect(pointBadgeText(DEFAULT_POINT_TYPES[0], 1)).toBe('FB');
    expect(pointBadgeText(DEFAULT_POINT_TYPES[0], 4)).toBe('FB×4');
  });

  it('lists points in the legend even on a page without rooms', () => {
    const state = emptyState();
    state.points = [point('a', 'power', 0, 2)];
    const layout = legendLayout(info, state, 0, 'Plan');
    expect(layout.groups).toHaveLength(0);
    expect(layout.points).toHaveLength(1);
    expect(layout.items.some(item => item.type === 'badge' && item.text === 'P')).toBe(true);
    expect(layout.items.some(item => item.type === 'text' && item.text === 'Power socket × 2')).toBe(true);
  });

  it('draws a closed rounded rectangle', () => {
    const shape = roundedRect(0, 0, 40, 10, 5);
    expect(shape).toHaveLength(8);
    expect(shape[0].control).toEqual({ x: 0, y: 0 });
  });

  it('validates points in version 2 projects only', () => {
    const state = { ...emptyState(), points: [point('a', 'data')] };
    expect(validateProject(file(2, state)).state.points).toHaveLength(1);
    expect(() => validateProject(file(1, state))).toThrow();
    expect(validateProject(file(2, emptyState())).version).toBe(2);
    for (const bad of [
      { ...state, points: [point('a', 'unknown')] },
      { ...state, points: [point('a', 'data'), point('a', 'data')] },
      { ...state, points: [{ ...point('a', 'data'), quantity: 0 }] },
      { ...state, points: [{ ...point('a', 'data'), quantity: 1.5 }] },
      { ...state, points: [{ ...point('a', 'data'), notes: 'x'.repeat(301) }] },
      { ...state, pointTypes: [] },
      { ...state, pointTypes: [{ id: 'data', code: 'TOOLONGCODE', label: 'Data', color: '#000000' }] },
    ]) expect(() => validateProject(file(2, bad))).toThrow();
  });
});

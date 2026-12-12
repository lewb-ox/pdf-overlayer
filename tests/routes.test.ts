import { describe, expect, it } from 'vitest';
import { emptyState, legendLayout, projectVersion, validateProject, type Matrix, type Overlay } from '../src/model';
import { formatArea, formatLength, METRES_PER_POINT, parseDistance, polylineLength, scaleFromPoints, scaleFromRatio, validScale } from '../src/measure';
import { buildSchedule, scheduleCsv } from '../src/schedule';

const info = { width: 1190, height: 842, transform: [1, 0, 0, -1, 0, 842] as Matrix };
const file = (version: number, state: unknown) => ({ format: 'pdf-overlayer', version, filename: 'Plan.pdf', pdf: '', state });
const route = (id: string, typeId = 'tray', page = 0, vertices = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }]) => ({ id, page, typeId, vertices });
const room: Overlay = { id: 'r', page: 0, name: 'Hall', categoryId: 'teaching', number: undefined, vertices: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }] };

describe('measuring', () => {
  it('reads distances in m, cm and mm', () => {
    expect(parseDistance('3.6')).toBe(3.6);
    expect(parseDistance('3,6 m')).toBe(3.6);
    expect(parseDistance('360cm')).toBe(3.6);
    expect(parseDistance(' 3600 mm ')).toBe(3.6);
    for (const bad of ['', '0', '-2', 'abc', '3 ft', '1e3']) expect(parseDistance(bad)).toBeNull();
  });

  it('sets a scale from a ratio or from two points and a distance', () => {
    const ratio = scaleFromRatio(100);
    expect(ratio.metresPerPoint).toBeCloseTo(METRES_PER_POINT * 100);
    expect(ratio.source).toBe('1:100');
    // 72 points is one inch of paper; at 1:50 that is 1.27 m.
    const measured = scaleFromPoints({ x: 0, y: 0 }, { x: 72, y: 0 }, 1.27)!;
    expect(measured.metresPerPoint).toBeCloseTo(ratio.metresPerPoint / 2);
    expect(measured.source).toBe('Calibrated, about 1:50');
    expect(scaleFromPoints({ x: 1, y: 1 }, { x: 1, y: 1 }, 2)).toBeNull();
    expect(scaleFromPoints({ x: 0, y: 0 }, { x: 1, y: 0 }, 0)).toBeNull();
    expect(validScale(ratio)).toBe(true);
    expect(validScale({ metresPerPoint: -1, source: 'x' })).toBe(false);
    expect(validScale({ metresPerPoint: Infinity, source: 'x' })).toBe(false);
  });

  it('measures and formats lengths and areas', () => {
    expect(polylineLength(route('a').vertices)).toBe(150);
    expect(formatLength(3.14159)).toBe('3.14 m');
    expect(formatLength(42.06)).toBe('42.1 m');
    expect(formatArea(12.34)).toBe('12.3 m²');
  });
});

describe('routes', () => {
  it('needs file version 3 only for scales, route types or routes', () => {
    expect(projectVersion(emptyState())).toBe(1);
    expect(projectVersion({ ...emptyState(), points: [{ id: 'p', page: 0, typeId: 'data', position: { x: 0, y: 0 }, quantity: 1 }] })).toBe(2);
    expect(projectVersion({ ...emptyState(), routes: [route('a')] })).toBe(3);
    expect(projectVersion({ ...emptyState(), scales: { 0: scaleFromRatio(100) } })).toBe(3);
    expect(projectVersion({ ...emptyState(), scales: {} })).toBe(1);
  });

  it('validates routes and scales in version 3 projects only', () => {
    const state = { ...emptyState(), routes: [route('a')], scales: { 0: scaleFromRatio(100) } };
    expect(validateProject(file(3, state)).state.routes).toHaveLength(1);
    expect(() => validateProject(file(2, state))).toThrow();
    expect(() => validateProject(file(2, { ...emptyState(), scales: { 0: scaleFromRatio(50) } }))).toThrow();
    for (const bad of [
      { ...state, routes: [route('a', 'unknown')] },
      { ...state, routes: [route('a'), route('a')] },
      { ...state, routes: [route('a', 'tray', 0, [{ x: 0, y: 0 }])] },
      { ...state, routes: [route('a', 'tray', -1)] },
      { ...state, routes: [{ ...route('a'), notes: 'x'.repeat(301) }] },
      { ...state, scales: { first: scaleFromRatio(100) } },
      { ...state, scales: { 0: { metresPerPoint: 0, source: '1:0' } } },
      { ...state, routeTypes: [] },
      { ...state, routeTypes: [{ id: 'x', label: 'X', color: 'red', dash: [] }] },
    ]) expect(() => validateProject(file(3, bad))).toThrow();
    expect(() => validateProject(file(4, state))).toThrow();
  });

  it('lists routes in the legend, with lengths once the page has a scale', () => {
    const state = { ...emptyState(), routes: [route('a'), route('b', 'cable'), route('c', 'tray', 1)] };
    let layout = legendLayout(info, state, 0, 'Plan');
    expect(layout.routes.map(r => [r.type.id, r.count])).toEqual([['tray', 1], ['cable', 1]]);
    expect(layout.items.filter(item => item.type === 'line')).toHaveLength(2);
    expect(layout.items.some(item => item.type === 'text' && item.text === 'Routes')).toBe(true);
    // 150 points at 1:100 is 150 / 72 × 2.54 m.
    layout = legendLayout(info, { ...state, scales: { 0: scaleFromRatio(100) } }, 0, 'Plan');
    expect(layout.items.some(item => item.type === 'text' && /· 5\.29 m$/.test(item.text))).toBe(true);
    expect(legendLayout(info, emptyState(), 0, 'Plan').routes).toHaveLength(0);
  });

  it('adds route lengths, room areas and route totals to the schedule', () => {
    const scale = scaleFromRatio(100);
    const state = { ...emptyState(), overlays: [room], routes: [route('a'), route('b'), route('c', 'tray', 1)], scales: { 0: scale } };
    const schedule = buildSchedule(state);
    expect(schedule.emptyRooms[0].roomArea).toBeCloseTo(100 * 100 * scale.metresPerPoint ** 2);
    expect(schedule.routes.map(r => r.metres === undefined)).toEqual([false, false, true]);
    expect(schedule.routeTotals).toHaveLength(1);
    expect(schedule.routeTotals[0]).toMatchObject({ count: 3, unmeasured: 1 });
    expect(schedule.routeTotals[0].metres).toBeCloseTo(2 * 150 * scale.metresPerPoint);
    const csv = scheduleCsv(schedule);
    expect(csv).toContain('1,1,Hall,AV1,12.45,,,0,,,');
    expect(csv).toContain('1,,,,,,Cable tray,1,,5.29,');
    expect(csv).toContain('2,,,,,,Cable tray,1,,,');
  });
});

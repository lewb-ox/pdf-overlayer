import { describe, expect, it } from 'vitest';
import { emptyState, validateProject, type Overlay } from '../src/model';
import { buildSchedule, csvField, flatten, insidePolygon, NO_ROOM, roomForPoints, scheduleCsv } from '../src/schedule';

const square = (id: string, x: number, y: number, size: number, extra: Partial<Overlay> = {}): Overlay => ({
  id, page: 0, name: `Room ${id}`, categoryId: 'teaching', number: undefined,
  vertices: [{ x, y }, { x: x + size, y }, { x: x + size, y: y + size }, { x, y: y + size }], ...extra,
});
const point = (id: string, typeId: string, x: number, y: number, extra = {}) => ({ id, page: 0, typeId, position: { x, y }, quantity: 1, ...extra });

describe('schedule', () => {
  it('finds the room a point is in, preferring the smallest of overlapping rooms', () => {
    const state = emptyState();
    state.overlays = [square('big', 0, 0, 200), square('small', 50, 50, 40), square('hidden', 300, 0, 50, { hidden: true }), square('other', 0, 0, 200, { page: 1 })];
    state.points = [point('a', 'data', 60, 60), point('b', 'data', 150, 150), point('c', 'data', 310, 10), point('d', 'data', 500, 500)];
    const rooms = roomForPoints(state);
    expect(rooms.get('a')?.id).toBe('small');
    expect(rooms.get('b')?.id).toBe('big');
    expect(rooms.has('c')).toBe(false);
    expect(rooms.has('d')).toBe(false);
  });

  it('follows curved room edges', () => {
    const curved = flatten([{ x: 0, y: 0 }, { x: 100, y: 0, control: { x: 50, y: -60 } }, { x: 100, y: 100 }, { x: 0, y: 100 }]);
    expect(insidePolygon({ x: 50, y: -20 }, curved)).toBe(true);
    expect(insidePolygon({ x: 50, y: -40 }, curved)).toBe(false);
  });

  it('sorts rows by page, room and type, totals by type, and lists rooms with no points', () => {
    const state = emptyState();
    state.overlays = [square('1', 0, 0, 100, { number: 1 }), square('2', 200, 0, 100, { number: 2 }), square('3', 400, 0, 100, { number: 3 })];
    state.points = [point('a', 'data', 250, 50, { quantity: 2, mountingHeight: '450 mm AFF' }), point('b', 'floor-box', 260, 50), point('c', 'data', 50, 50), point('d', 'power', 900, 900)];
    const schedule = buildSchedule(state);
    expect(schedule.rows.map(row => [row.roomNumber, row.type.code])).toEqual([[1, 'D'], [2, 'FB'], [2, 'D'], [undefined, 'P']]);
    expect(schedule.rows[3].room).toBe(NO_ROOM);
    expect(schedule.totals.map(t => [t.type.code, t.count])).toEqual([['FB', 1], ['D', 3], ['P', 1]]);
    expect(schedule.emptyRooms.map(r => r.roomNumber)).toEqual([3]);
    const csv = scheduleCsv(schedule);
    expect(csv.startsWith('﻿Page,Room no.,Room,Category,Room area (m²),Code')).toBe(true);
    expect(csv).toContain('1,2,Room 2,AV1,,D,Data outlet,2,450 mm AFF,,');
    expect(csv.trim().split('\r\n')).toHaveLength(6);
  });

  it('quotes CSV fields and stops spreadsheet formulas', () => {
    expect(csvField('Plain')).toBe('Plain');
    expect(csvField('a, b')).toBe('"a, b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvField('+44')).toBe("'+44");
  });

  it('saves the PDF schedule option', () => {
    const file = (state: unknown) => ({ format: 'pdf-overlayer', version: 1, filename: 'x.pdf', pdf: '', state });
    expect(validateProject(file({ ...emptyState(), scheduleInPdf: true })).state.scheduleInPdf).toBe(true);
    expect(() => validateProject(file({ ...emptyState(), scheduleInPdf: 'yes' }))).toThrow();
  });
});

import { roomNumbers } from './legend';
import type { EditorState, Overlay, Point, Vertex } from './model';
import { DEFAULT_POINT_TYPES, type PlacedPoint, type PointType } from './points';
import { DEFAULT_ROUTE_TYPES, type Route, type RouteType } from './routes';
import { polylineLength } from './measure';

/** A room outline as a plain polygon, with each curved edge split into short straight pieces. */
export function flatten(vertices: Vertex[], steps = 12): Point[] {
  const polygon: Point[] = [];
  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i], b = vertices[(i + 1) % vertices.length];
    polygon.push({ x: a.x, y: a.y });
    if (b.control) for (let n = 1; n < steps; n++) {
      const t = n / steps, u = 1 - t;
      polygon.push({ x: u * u * a.x + 2 * u * t * b.control.x + t * t * b.x, y: u * u * a.y + 2 * u * t * b.control.y + t * t * b.y });
    }
  }
  return polygon;
}
export function polygonArea(polygon: Point[]) {
  let area = 0;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length];
    area += a.x * b.y - b.x * a.y;
  }
  return Math.abs(area) / 2;
}
export function insidePolygon(p: Point, polygon: Point[]) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** The room each point sits in. Where rooms overlap, the smallest one wins. Hidden rooms are ignored. */
export function roomForPoints(state: EditorState): Map<string, Overlay> {
  const shapes = state.overlays.filter(o => !o.hidden).map(room => {
    const polygon = flatten(room.vertices);
    return { room, polygon, area: polygonArea(polygon) };
  }).sort((a, b) => a.area - b.area);
  const result = new Map<string, Overlay>();
  for (const point of state.points ?? []) {
    const match = shapes.find(shape => shape.room.page === point.page && insidePolygon(point.position, shape.polygon));
    if (match) result.set(point.id, match.room);
  }
  return result;
}

export interface ScheduleRow {
  page: number;
  roomNumber?: number;
  room: string;
  category: string;
  /** Room area in square metres, when its page has a scale. */
  roomArea?: number;
  type: PointType;
  quantity: number;
  mountingHeight: string;
  notes: string;
  point: PlacedPoint;
}
export interface Schedule {
  rows: ScheduleRow[];
  /** Totals per point type over the whole project, in the type list's order. */
  totals: { type: PointType; count: number }[];
  /** Visible rooms with no points, so nothing marked on the plan is missing from the schedule. */
  emptyRooms: { page: number; roomNumber: number; room: string; category: string; roomArea?: number }[];
  /** Every route, with its length in metres when its page has a scale. */
  routes: { page: number; type: RouteType; metres?: number; notes: string; route: Route }[];
  /** Per route type: how many, and the total length of those on pages with a scale. */
  routeTotals: { type: RouteType; count: number; metres: number; unmeasured: number }[];
}

export const NO_ROOM = 'Not in a marked room';

/** Every placed point with its room, sorted by page, then room number, then point type. */
export function buildSchedule(state: EditorState): Schedule {
  const types = state.pointTypes ?? DEFAULT_POINT_TYPES;
  const typeOrder = new Map(types.map((type, i) => [type.id, i]));
  const typeById = new Map(types.map(type => [type.id, type]));
  const categories = new Map(state.categories.map(c => [c.id, c.label]));
  const numbers = roomNumbers(state.overlays);
  const rooms = roomForPoints(state);
  const area = (room: Overlay) => {
    const scale = state.scales?.[room.page];
    return scale ? polygonArea(flatten(room.vertices)) * scale.metresPerPoint ** 2 : undefined;
  };
  const rows: ScheduleRow[] = [];
  for (const point of state.points ?? []) {
    const type = typeById.get(point.typeId);
    if (!type) continue;
    const room = rooms.get(point.id);
    rows.push({
      page: point.page, roomNumber: room ? numbers.get(room.id) : undefined, room: room?.name ?? NO_ROOM,
      category: room ? categories.get(room.categoryId) ?? '' : '', roomArea: room ? area(room) : undefined, type, quantity: point.quantity,
      mountingHeight: point.mountingHeight ?? '', notes: point.notes ?? '', point,
    });
  }
  rows.sort((a, b) => a.page - b.page || (a.roomNumber ?? Infinity) - (b.roomNumber ?? Infinity)
    || typeOrder.get(a.type.id)! - typeOrder.get(b.type.id)! || a.point.position.y - b.point.position.y || a.point.position.x - b.point.position.x);
  const totals = types.map(type => ({ type, count: rows.filter(row => row.type.id === type.id).reduce((sum, row) => sum + row.quantity, 0) }))
    .filter(total => total.count > 0);
  const withPoints = new Set([...rooms.values()].map(room => room.id));
  const emptyRooms = state.overlays.filter(o => !o.hidden && !withPoints.has(o.id))
    .map(o => ({ page: o.page, roomNumber: numbers.get(o.id)!, room: o.name, category: categories.get(o.categoryId) ?? '', roomArea: area(o) }))
    .sort((a, b) => a.page - b.page || a.roomNumber - b.roomNumber);
  const routeTypes = state.routeTypes ?? DEFAULT_ROUTE_TYPES;
  const routeTypeById = new Map(routeTypes.map(type => [type.id, type]));
  const routes = (state.routes ?? []).flatMap(route => {
    const type = routeTypeById.get(route.typeId);
    const scale = state.scales?.[route.page];
    return type ? [{ page: route.page, type, metres: scale ? polylineLength(route.vertices) * scale.metresPerPoint : undefined, notes: route.notes ?? '', route }] : [];
  }).sort((a, b) => a.page - b.page || routeTypes.indexOf(a.type) - routeTypes.indexOf(b.type));
  const routeTotals = routeTypes.map(type => {
    const own = routes.filter(r => r.type.id === type.id);
    return { type, count: own.length, metres: own.reduce((sum, r) => sum + (r.metres ?? 0), 0), unmeasured: own.filter(r => r.metres === undefined).length };
  }).filter(total => total.count);
  return { rows, totals, emptyRooms, routes, routeTotals };
}

/** One CSV field: quoted when needed, and guarded so spreadsheet apps never run it as a formula. */
export function csvField(value: string | number) {
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** The schedule as CSV, with a byte order mark so Excel reads non-Latin text correctly. */
export function scheduleCsv(schedule: Schedule): string {
  const decimals = (value?: number) => value === undefined ? '' : value.toFixed(2);
  const lines = [['Page', 'Room no.', 'Room', 'Category', 'Room area (m²)', 'Code', 'Item', 'Quantity', 'Mounting height', 'Length (m)', 'Notes']];
  for (const row of schedule.rows) lines.push([String(row.page + 1), row.roomNumber ? String(row.roomNumber) : '', row.room, row.category, decimals(row.roomArea),
    row.type.code, row.type.label, String(row.quantity), row.mountingHeight, '', row.notes]);
  for (const room of schedule.emptyRooms) lines.push([String(room.page + 1), String(room.roomNumber), room.room, room.category, decimals(room.roomArea), '', '', '0', '', '', '']);
  for (const route of schedule.routes) lines.push([String(route.page + 1), '', '', '', '', '', route.type.label, '1', '', decimals(route.metres), route.notes]);
  return '﻿' + lines.map(line => line.map(csvField).join(',')).join('\r\n') + '\r\n';
}

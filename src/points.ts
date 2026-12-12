import { measureLegendText } from './legend';
import type { PageInfo, Point, Vertex } from './model';
import type { SymbolAttributes } from './symbols';

/**
 * A kind of placed point, such as a floor box or a data outlet. A type with a symbol is
 * drawn as that symbol in its colour; otherwise a point is its short code in a badge.
 * Types are saved in each project so it opens the same on any computer.
 */
export interface PointType { id: string; code: string; label: string; color: string; symbolId?: string }
/** One placed item on the plan: what it is, where, how many, and at what height. */
export interface PlacedPoint {
  id: string;
  page: number;
  typeId: string;
  position: Point;
  quantity: number;
  mountingHeight?: string;
  notes?: string;
  /** Symbol rotation in degrees, clockwise on the plan. */
  rotation?: number;
  /** Symbol size relative to its standard printed size. */
  size?: number;
  /** Attribute text drawn round a symbol. */
  attributes?: SymbolAttributes;
}

export const POINT_LIMITS = { code: 6, label: 60, mountingHeight: 40, notes: 300, quantity: 999, types: 100, attribute: 8, minSize: 0.25, maxSize: 8 };

export const DEFAULT_POINT_TYPES: PointType[] = [
  { id: 'floor-box', code: 'FB', label: 'Floor box', color: '#B45309' },
  { id: 'data', code: 'D', label: 'Data outlet', color: '#1D4ED8' },
  { id: 'power', code: 'P', label: 'Power socket', color: '#B91C1C' },
  { id: 'wall-plate', code: 'WP', label: 'AV wall plate', color: '#6D28D9' },
  { id: 'display', code: 'DISP', label: 'Display position', color: '#0F766E' },
];

/** The text in a point's badge: its code, and the quantity when there is more than one. */
export const pointBadgeText = (type: Pick<PointType, 'code'>, quantity: number) => quantity > 1 ? `${type.code}×${quantity}` : type.code;

/** A badge with rounded ends centred on (cx, cy), sized to its text. Shared by the plan, legend and PDF. */
export function badgeBox(text: string, cx: number, cy: number, fontSize: number) {
  const height = fontSize * 1.75;
  const width = Math.max(height, measureLegendText(text, fontSize, 600) + fontSize * 1.1);
  return {
    x: cx - width / 2, y: cy - height / 2, width, height, fontSize,
    stroke: Math.max(0.5, fontSize * 0.15), textX: cx, baseline: cy + fontSize * 0.36,
  };
}
/** A rounded rectangle as straight edges with quadratic corners, so pdf-lib and SVG draw it alike. */
export function roundedRect(x: number, y: number, w: number, h: number, r: number): Vertex[] {
  r = Math.min(r, w / 2, h / 2);
  // A vertex's control point curves the edge that ends at it; the first vertex's curves the closing edge.
  return [
    { x: x + r, y, control: { x, y } }, { x: x + w - r, y },
    { x: x + w, y: y + r, control: { x: x + w, y } }, { x: x + w, y: y + h - r },
    { x: x + w - r, y: y + h, control: { x: x + w, y: y + h } }, { x: x + r, y: y + h },
    { x, y: y + h - r, control: { x, y: y + h } }, { x, y: y + r },
  ];
}
/** The badge for a placed point. Badges keep a fixed printed size, scaled down only on very small pages. */
export function pointBadgeLayout(text: string, position: Point, page: PageInfo) {
  return badgeBox(text, position.x, position.y, 9 * Math.min(1, page.width / 480, page.height / 340));
}

/** Totals of each point type on a page, in the order of the type list. */
export function pointCounts(points: PlacedPoint[], types: PointType[], page: number) {
  const totals = new Map<string, number>();
  for (const p of points) if (p.page === page) totals.set(p.typeId, (totals.get(p.typeId) ?? 0) + p.quantity);
  return types.filter(type => totals.has(type.id)).map(type => ({ type, count: totals.get(type.id)! }));
}

/** The attribute text shown round a point's symbol. A quantity above one fills the reference slot when that is empty. */
export function pointAttributes(point: Pick<PlacedPoint, 'attributes' | 'quantity'>): SymbolAttributes {
  const attributes = { ...point.attributes };
  if (point.quantity > 1 && !attributes.ref?.trim()) attributes.ref = `×${point.quantity}`;
  return attributes;
}

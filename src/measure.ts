import type { Point } from './model';

/** Real-world size of one PDF point on a page, and how the user set it. */
export interface PageScale { metresPerPoint: number; source: string }
/** A PDF point is 1/72 inch. */
export const METRES_PER_POINT = 0.0254 / 72;

/** The scale for a drawing printed at 1:ratio at its true page size, such as 1:100. */
export function scaleFromRatio(ratio: number): PageScale {
  return { metresPerPoint: METRES_PER_POINT * ratio, source: `1:${Number(ratio.toFixed(2))}` };
}
/** The scale from two points on the plan and the real distance between them, in metres. */
export function scaleFromPoints(a: Point, b: Point, metres: number): PageScale | null {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (!(length > 0) || !(metres > 0) || !Number.isFinite(metres)) return null;
  const metresPerPoint = metres / length;
  const ratio = metresPerPoint / METRES_PER_POINT;
  return { metresPerPoint, source: `Calibrated, about 1:${ratio >= 10 ? Math.round(ratio) : Number(ratio.toFixed(1))}` };
}
export const validScale = (scale: unknown): scale is PageScale => !!scale && typeof scale === 'object' &&
  Number.isFinite((scale as PageScale).metresPerPoint) && (scale as PageScale).metresPerPoint > 1e-7 && (scale as PageScale).metresPerPoint < 1e4 &&
  typeof (scale as PageScale).source === 'string' && (scale as PageScale).source.length <= 60;

export function polylineLength(points: Point[]) {
  let length = 0;
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  return length;
}
export const formatLength = (metres: number) => `${metres < 10 ? metres.toFixed(2) : metres.toFixed(1)} m`;
export const formatArea = (squareMetres: number) => `${squareMetres < 10 ? squareMetres.toFixed(2) : squareMetres.toFixed(1)} m²`;
/** Parses a distance typed as metres, or with an mm, cm or m suffix. Returns metres. */
export function parseDistance(value: string): number | null {
  const match = /^\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|m)?\s*$/i.exec(value);
  if (!match) return null;
  const number = Number(match[1].replace(',', '.'));
  const unit = (match[2] ?? 'm').toLowerCase();
  const metres = unit === 'mm' ? number / 1000 : unit === 'cm' ? number / 100 : number;
  return metres > 0 ? metres : null;
}

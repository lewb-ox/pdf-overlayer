import type { Point } from './model';

/** A revision cloud: a scalloped outline round a changed area, with an optional revision tag. */
export interface Cloud { id: string; page: number; x: number; y: number; width: number; height: number; revision?: string }

export const CLOUD_COLOR = '#C0262D';
export const CLOUD_WIDTH = 1.2;
export const CLOUD_LIMITS = { revision: 8, minSize: 6 };
/** Target length of one scallop, in PDF points. */
const SCALLOP = 14;
const STEPS = 8;

/**
 * The cloud's outline as a closed polygon: each side split into equal scallops,
 * each scallop a half circle bulging outwards.
 */
export function cloudOutline(cloud: Pick<Cloud, 'x' | 'y' | 'width' | 'height'>): Point[] {
  const { x, y, width, height } = cloud;
  const corners = [{ x, y }, { x: x + width, y }, { x: x + width, y: y + height }, { x, y: y + height }];
  const outline: Point[] = [];
  for (let side = 0; side < 4; side++) {
    const a = corners[side], b = corners[(side + 1) % 4];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const count = Math.max(1, Math.round(length / SCALLOP));
    const ux = (b.x - a.x) / length, uy = (b.y - a.y) / length;
    // Corners run clockwise on screen, so the outward normal is to the left of travel.
    const nx = uy, ny = -ux;
    const radius = length / count / 2;
    for (let i = 0; i < count; i++) {
      const cx = a.x + ux * radius * (2 * i + 1), cy = a.y + uy * radius * (2 * i + 1);
      for (let step = 0; step < STEPS; step++) {
        const angle = Math.PI * step / STEPS;
        outline.push({ x: cx - ux * radius * Math.cos(angle) + nx * radius * Math.sin(angle), y: cy - uy * radius * Math.cos(angle) + ny * radius * Math.sin(angle) });
      }
    }
  }
  return outline;
}

/** The revision tag: a triangle sitting on the cloud's top-right corner, with its label centred inside. */
export function cloudTag(cloud: Pick<Cloud, 'x' | 'y' | 'width'>) {
  const side = 18, height = side * Math.sqrt(3) / 2;
  const cx = cloud.x + cloud.width, base = cloud.y - 4;
  return {
    triangle: [{ x: cx - side / 2, y: base }, { x: cx, y: base - height }, { x: cx + side / 2, y: base }],
    x: cx, baseline: base - height * 0.22, size: 8.5,
  };
}

export function cloudFromCorners(a: Point, b: Point) {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
}

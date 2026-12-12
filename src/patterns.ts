import type { Category, Point } from './model';

/** Hatch patterns so rooms stay distinct when the plan is printed or copied in black and white. */
export const PATTERNS = ['diagonal', 'back-diagonal', 'horizontal', 'vertical', 'cross', 'grid'] as const;
export type Pattern = typeof PATTERNS[number];
const ANGLES: Record<Pattern, number[]> = {
  diagonal: [-45], 'back-diagonal': [45], horizontal: [0], vertical: [90], cross: [45, -45], grid: [0, 90],
};
/** Gap between hatch lines, and their width, in PDF points. */
export const HATCH_SPACING = 6;
export const HATCH_WIDTH = 0.5;

/** Each category gets the next pattern in turn; spacing widens after the first six so all stay distinct. */
export function patternFor(categories: Category[], categoryId: string): { pattern: Pattern; spacing: number } {
  const index = Math.max(0, categories.findIndex(c => c.id === categoryId));
  return { pattern: PATTERNS[index % PATTERNS.length], spacing: HATCH_SPACING * (1 + Math.floor(index / PATTERNS.length) * 0.6) };
}

/**
 * Hatch line segments that fill a polygon. Lines sit on a fixed grid across the page,
 * so neighbouring rooms with the same pattern line up.
 */
export function hatchSegments(polygon: Point[], pattern: Pattern, spacing = HATCH_SPACING, limit = 20_000): [Point, Point][] {
  const segments: [Point, Point][] = [];
  if (polygon.length < 3 || !(spacing > 0)) return segments;
  for (const degrees of ANGLES[pattern]) {
    const angle = degrees * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
    // Rotate the polygon so the hatch lines are horizontal, scan, then rotate back.
    const rotated = polygon.map(p => ({ x: p.x * cos + p.y * sin, y: -p.x * sin + p.y * cos }));
    const ys = rotated.map(p => p.y);
    // Skip lines that would run along the outline itself; allow for rounding after rotation.
    const start = (Math.floor((Math.min(...ys) + 1e-6) / spacing) + 1) * spacing, end = Math.max(...ys) - 1e-6;
    for (let y = start; y < end && segments.length < limit; y += spacing) {
      const xs: number[] = [];
      for (let i = 0; i < rotated.length; i++) {
        const a = rotated[i], b = rotated[(i + 1) % rotated.length];
        if ((a.y <= y) !== (b.y <= y)) xs.push(a.x + (y - a.y) / (b.y - a.y) * (b.x - a.x));
      }
      xs.sort((m, n) => m - n);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        if (xs[i + 1] - xs[i] < 0.01) continue;
        const back = (x: number) => ({ x: x * cos - y * sin, y: x * sin + y * cos });
        segments.push([back(xs[i]), back(xs[i + 1])]);
      }
    }
  }
  return segments;
}

/** The segments as SVG path data, optionally mapped to another coordinate space. */
export function hatchPath(segments: [Point, Point][], map: (p: Point) => Point = p => p) {
  return segments.map(([a, b]) => { const p = map(a), q = map(b); return `M ${+p.x.toFixed(2)} ${+p.y.toFixed(2)} L ${+q.x.toFixed(2)} ${+q.y.toFixed(2)}`; }).join(' ');
}

import type { Overlay, Point, Vertex } from './model';

/** Snap distances in screen pixels, so snapping feels the same at every zoom level. */
export const VERTEX_SNAP_PX = 9, EDGE_SNAP_PX = 6;

export type SnapKind = 'vertex' | 'edge' | 'angle';
export interface Snapped { point: Point; kind?: SnapKind }

function nearestOnSegment(p: Point, a: Point, b: Point): Point {
  const dx = b.x - a.x, dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0;
  return { x: a.x + t * dx, y: a.y + t * dy };
}

/** Keeps the line from `from` at a multiple of 45 degrees, as Shift does in drawing tools. */
export function constrainAngle(from: Point, p: Point): Point {
  const dx = p.x - from.x, dy = p.y - from.y;
  const length = Math.hypot(dx, dy);
  if (!length) return p;
  const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
  // Project onto the chosen direction so the point stays under the pointer along that line.
  const along = dx * Math.cos(angle) + dy * Math.sin(angle);
  return { x: from.x + along * Math.cos(angle), y: from.y + along * Math.sin(angle) };
}

/**
 * Snaps a point to the nearest corner of another room, then to the nearest straight edge,
 * so neighbouring rooms can share walls exactly. `scale` is screen pixels per PDF point.
 * Curved edges are not snapped to.
 */
export function snapToRooms(p: Point, rooms: Pick<Overlay, 'vertices'>[], scale: number, extra: Point[] = []): Snapped {
  const vertexLimit = VERTEX_SNAP_PX / scale, edgeLimit = EDGE_SNAP_PX / scale;
  let best: Snapped | undefined, bestDistance = vertexLimit;
  for (const v of [...rooms.flatMap(room => room.vertices), ...extra]) {
    const d = Math.hypot(v.x - p.x, v.y - p.y);
    if (d <= bestDistance) { bestDistance = d; best = { point: { x: v.x, y: v.y }, kind: 'vertex' }; }
  }
  if (best) return best;
  bestDistance = edgeLimit;
  for (const room of rooms) {
    const vertices: Vertex[] = room.vertices;
    for (let i = 0; i < vertices.length; i++) {
      const b = vertices[(i + 1) % vertices.length];
      if (b.control) continue;
      const q = nearestOnSegment(p, vertices[i], b);
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d <= bestDistance) { bestDistance = d; best = { point: q, kind: 'edge' }; }
    }
  }
  return best ?? { point: p };
}

/** The four corners of a rectangle drawn from one corner to the opposite one. */
export function rectangleCorners(a: Point, b: Point): Vertex[] {
  return [{ x: a.x, y: a.y }, { x: b.x, y: a.y }, { x: b.x, y: b.y }, { x: a.x, y: b.y }];
}

/** A copy of a room's outline moved by (dx, dy), kept inside a page of the given size. */
export function offsetVertices(vertices: Vertex[], dx: number, dy: number, width: number, height: number): Vertex[] | null {
  const xs = vertices.flatMap(v => v.control ? [v.x, v.control.x] : [v.x]);
  const ys = vertices.flatMap(v => v.control ? [v.y, v.control.y] : [v.y]);
  // Pull the offset back so the copy stays on the page; give up if the room is larger than the page.
  const fit = (offset: number, min: number, max: number, size: number) => {
    if (max - min > size) return null;
    return Math.max(-min, Math.min(size - max, offset));
  };
  const x = fit(dx, Math.min(...xs), Math.max(...xs), width), y = fit(dy, Math.min(...ys), Math.max(...ys), height);
  if (x === null || y === null) return null;
  const move = (p: Point) => ({ x: p.x + x, y: p.y + y });
  return vertices.map(v => ({ ...move(v), ...(v.control ? { control: move(v.control) } : {}) }));
}

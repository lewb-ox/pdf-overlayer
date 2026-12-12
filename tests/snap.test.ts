import { describe, expect, it } from 'vitest';
import { constrainAngle, offsetVertices, rectangleCorners, snapToRooms } from '../src/snap';
import { validShape } from '../src/model';

const room = { vertices: [{ x: 100, y: 100 }, { x: 200, y: 100 }, { x: 200, y: 200 }, { x: 100, y: 200 }] };

describe('snapping', () => {
  it('snaps to a nearby corner before an edge', () => {
    expect(snapToRooms({ x: 203, y: 98 }, [room], 2)).toEqual({ point: { x: 200, y: 100 }, kind: 'vertex' });
    expect(snapToRooms({ x: 150, y: 102 }, [room], 2)).toEqual({ point: { x: 150, y: 100 }, kind: 'edge' });
    expect(snapToRooms({ x: 150, y: 150 }, [room], 2)).toEqual({ point: { x: 150, y: 150 } });
  });

  it('uses screen distance, so zooming in narrows the snap range', () => {
    expect(snapToRooms({ x: 150, y: 104 }, [room], 1).kind).toBe('edge');
    expect(snapToRooms({ x: 150, y: 104 }, [room], 4).kind).toBeUndefined();
  });

  it('does not snap to curved edges', () => {
    const curved = { vertices: [{ x: 0, y: 0 }, { x: 100, y: 0, control: { x: 50, y: -40 } }, { x: 100, y: 100 }] };
    expect(snapToRooms({ x: 50, y: 1 }, [curved], 2).kind).toBeUndefined();
  });

  it('keeps lines at 45-degree steps', () => {
    const p = constrainAngle({ x: 0, y: 0 }, { x: 100, y: 7 });
    expect(p.x).toBeCloseTo(100); expect(p.y).toBeCloseTo(0);
    const d = constrainAngle({ x: 0, y: 0 }, { x: 50, y: 55 });
    expect(d.x).toBeCloseTo(d.y);
  });
});

describe('rectangles and copies', () => {
  it('builds a valid rectangle from two corners in any direction', () => {
    const corners = rectangleCorners({ x: 50, y: 80 }, { x: 10, y: 20 });
    expect(corners).toHaveLength(4);
    expect(validShape(corners)).toBe(true);
  });

  it('keeps an offset copy on the page and rejects rooms larger than the page', () => {
    const moved = offsetVertices(room.vertices, 14, 14, 300, 300)!;
    expect(moved[0]).toEqual({ x: 114, y: 114 });
    const clamped = offsetVertices(room.vertices, 500, 0, 250, 300)!;
    expect(Math.max(...clamped.map(v => v.x))).toBe(250);
    expect(offsetVertices(room.vertices, 0, 0, 80, 300)).toBeNull();
    const curved = offsetVertices([{ x: 0, y: 0 }, { x: 10, y: 0, control: { x: 5, y: 5 } }, { x: 10, y: 10 }], 1, 2, 100, 100)!;
    expect(curved[1].control).toEqual({ x: 6, y: 7 });
  });
});

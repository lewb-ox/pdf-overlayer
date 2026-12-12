import { describe, expect, it } from 'vitest';
import { emptyState, projectVersion, validateProject } from '../src/model';
import { cloudFromCorners, cloudOutline, cloudTag } from '../src/clouds';

const file = (version: number, state: unknown) => ({ format: 'pdf-overlayer', version, filename: 'Plan.pdf', pdf: '', state });
const cloud = { id: 'c', page: 0, x: 100, y: 100, width: 140, height: 70, revision: 'B' };

describe('revision clouds', () => {
  it('builds a scalloped outline that bulges outside the area', () => {
    const outline = cloudOutline(cloud);
    // 10 scallops across, 5 down, each drawn with 8 points.
    expect(outline).toHaveLength((10 + 5 + 10 + 5) * 8);
    const xs = outline.map(p => p.x), ys = outline.map(p => p.y);
    expect(Math.min(...xs)).toBeLessThan(100);
    expect(Math.max(...xs)).toBeGreaterThan(240);
    expect(Math.min(...ys)).toBeLessThan(100);
    expect(Math.max(...ys)).toBeGreaterThan(170);
    // Scallops on the top edge rise above it, never dip into the area.
    expect(outline.slice(0, 80).every(p => p.y <= 100 + 1e-9)).toBe(true);
  });

  it('places the revision tag above the top-right corner', () => {
    const tag = cloudTag(cloud);
    expect(tag.triangle[1].x).toBe(240);
    expect(tag.triangle.every(p => p.y < 100)).toBe(true);
    expect(cloudFromCorners({ x: 50, y: 80 }, { x: 10, y: 20 })).toEqual({ x: 10, y: 20, width: 40, height: 60 });
  });

  it('needs file version 4 and validates clouds', () => {
    const state = { ...emptyState(), clouds: [cloud] };
    expect(projectVersion(state)).toBe(4);
    expect(validateProject(file(4, state)).state.clouds).toHaveLength(1);
    expect(() => validateProject(file(3, state))).toThrow();
    for (const bad of [
      [cloud, cloud],
      [{ ...cloud, width: 0 }],
      [{ ...cloud, x: Infinity }],
      [{ ...cloud, page: -1 }],
      [{ ...cloud, revision: 'TOO LONG REV' }],
    ]) expect(() => validateProject(file(4, { ...state, clouds: bad }))).toThrow();
  });
});

import { describe, expect, it } from 'vitest';
import { emptyState, validateProject } from '../src/model';
import { hatchPath, hatchSegments, PATTERNS, patternFor } from '../src/patterns';

const square = [{ x: 0, y: 0 }, { x: 60, y: 0 }, { x: 60, y: 60 }, { x: 0, y: 60 }];

describe('black and white patterns', () => {
  it('gives each category its own pattern, widening the spacing after the first six', () => {
    const categories = Array.from({ length: 8 }, (_, i) => ({ id: `c${i}`, label: `C${i}`, color: '#000000', opacity: 0.3 }));
    expect(categories.slice(0, 6).map(c => patternFor(categories, c.id).pattern)).toEqual([...PATTERNS]);
    expect(patternFor(categories, 'c6').pattern).toBe('diagonal');
    expect(patternFor(categories, 'c6').spacing).toBeGreaterThan(patternFor(categories, 'c0').spacing);
  });

  it('fills a polygon with lines that stay inside it', () => {
    const horizontal = hatchSegments(square, 'horizontal', 6);
    expect(horizontal).toHaveLength(9);
    for (const [a, b] of horizontal) { expect(a.y).toBeCloseTo(b.y); expect(Math.abs(b.x - a.x)).toBeCloseTo(60); }
    expect(hatchSegments(square, 'grid', 6)).toHaveLength(18);
    for (const [a, b] of hatchSegments(square, 'diagonal', 6)) for (const p of [a, b]) {
      expect(p.x).toBeGreaterThanOrEqual(-1e-6); expect(p.x).toBeLessThanOrEqual(60 + 1e-6);
      expect(p.y).toBeGreaterThanOrEqual(-1e-6); expect(p.y).toBeLessThanOrEqual(60 + 1e-6);
    }
  });

  it('splits lines across a concave room', () => {
    const u = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 50 }, { x: 40, y: 50 }, { x: 40, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 60 }, { x: 0, y: 60 }];
    const segments = hatchSegments(u, 'horizontal', 6);
    expect(segments.filter(([a]) => Math.abs(a.y - 24) < 1e-6)).toHaveLength(2);
    expect(segments.filter(([a]) => Math.abs(a.y - 54) < 1e-6)).toHaveLength(1);
  });

  it('writes SVG path data and handles empty shapes', () => {
    expect(hatchPath([[{ x: 0, y: 1 }, { x: 2.5, y: 1 }]])).toBe('M 0 1 L 2.5 1');
    expect(hatchSegments(square.slice(0, 2), 'cross')).toEqual([]);
  });

  it('saves the setting in projects of any version', () => {
    const file = { format: 'pdf-overlayer', version: 1, filename: 'Plan.pdf', pdf: '', state: { ...emptyState(), patterns: true } };
    expect(validateProject(file).state.patterns).toBe(true);
    expect(() => validateProject({ ...file, state: { ...file.state, patterns: 'yes' } })).toThrow();
  });
});

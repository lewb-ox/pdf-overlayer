import { describe, expect, it } from 'vitest';
import { emptyState, formatIssueDate, issueLines, legendLayout, legendText, validateProject, type Matrix } from '../src/model';
import { zoomLevel, MAX_ZOOM, MIN_ZOOM } from '../src/zoom';

const info = { width: 1190, height: 842, transform: [1, 0, 0, -1, 0, 842] as Matrix };
const project = (state: unknown) => ({ format: 'pdf-overlayer', version: 1, filename: 'Plan.pdf', pdf: '', state });

describe('project-wide legend text', () => {
  it('uses the page text, then the project text, then the default', () => {
    const state = emptyState();
    expect(legendText(state, 0, 'title', 'Plan')).toBe('Plan');
    expect(legendText(state, 0, 'subtitle')).toBe('AV category overlay');
    state.projectInfo = { title: 'Building A', note: 'Shared note' };
    expect(legendText(state, 0, 'title', 'Plan')).toBe('Building A');
    expect(legendText(state, 3, 'note')).toBe('Shared note');
    state.legends[1] = { visible: true, x: 0, y: 0, title: 'Level 1', note: '' };
    expect(legendText(state, 1, 'title', 'Plan')).toBe('Level 1');
    expect(legendText(state, 1, 'note')).toBe('');
    expect(legendText(state, 0, 'title', 'Plan')).toBe('Building A');
  });

  it('prints issue details at the foot of the legend', () => {
    const state = emptyState();
    state.overlays.push({ id: 'a', page: 0, name: 'Boardroom', categoryId: state.categories[0].id, vertices: [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 50 }] });
    const before = legendLayout(info, state, 0, 'Plan');
    state.projectInfo = { drawingNumber: 'AV-001', revision: 'P02', status: 'For pricing', issueDate: '2026-12-12', issuedBy: 'AV team' };
    expect(issueLines(state)).toEqual(['Drawing AV-001 · Rev P02 · For pricing', 'Issued 12 Dec 2026 by AV team']);
    const after = legendLayout(info, state, 0, 'Plan');
    expect(after.height).toBeGreaterThan(before.height);
    expect(after.items.some(item => item.type === 'rule')).toBe(true);
    expect(after.items.filter(item => item.type === 'text').map(item => item.text)).toContain('Issued 12 Dec 2026 by AV team');
  });

  it('leaves out blank issue fields', () => {
    const state = emptyState();
    state.projectInfo = { revision: ' ', issuedBy: 'Lee' };
    expect(issueLines(state)).toEqual(['by Lee']);
    state.projectInfo = {};
    expect(issueLines(state)).toEqual([]);
    expect(formatIssueDate('2026-01-05')).toBe('5 Jan 2026');
    expect(formatIssueDate('not a date')).toBe('not a date');
  });

  it('accepts valid project details and rejects bad ones', () => {
    const state = emptyState();
    expect(validateProject(project(state)).state.projectInfo).toBeUndefined();
    state.projectInfo = { title: 'Building A', drawingNumber: 'AV-001', issueDate: '2026-12-12' };
    expect(validateProject(project(state)).state.projectInfo?.drawingNumber).toBe('AV-001');
    for (const projectInfo of [[], { unknown: 'x' }, { revision: 5 }, { revision: 'x'.repeat(21) }, { issueDate: '12/12/2026' }]) {
      expect(() => validateProject(project({ ...emptyState(), projectInfo }))).toThrow();
    }
  });
});

describe('wheel zoom', () => {
  it('zooms in for negative deltas and stays within limits', () => {
    expect(zoomLevel(1, -100)).toBeGreaterThan(1);
    expect(zoomLevel(1, 100)).toBeLessThan(1);
    expect(zoomLevel(MAX_ZOOM, -1000)).toBe(MAX_ZOOM);
    expect(zoomLevel(MIN_ZOOM, 1000)).toBe(MIN_ZOOM);
    expect(zoomLevel(1, -100000)).toBeCloseTo(Math.exp(0.5));
  });
});

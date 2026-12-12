import { describe, expect, it } from 'vitest';
import { PDFArray, PDFDocument, PDFHexString, PDFName } from 'pdf-lib';
import { LIMITS, renderScale } from '../src/limits';
import { checkPageTree } from '../src/pageTree';
import { COMMENT_LIMIT, checkProjectBudgets, emptyState, validateProject, type EditorState, type PageInfo } from '../src/model';
import { readPdfComments } from '../src/pdfComments';
import { readDxfComments } from '../src/dxfComments';

const encoder = new TextEncoder();
const dxf = (comments: string[]) => encoder.encode([...comments.flatMap(text => ['999', text]), '0', 'SECTION', '0', 'EOF', ''].join('\n'));
const project = (state: EditorState, filename = 'plan.pdf') => ({ format: 'pdf-overlayer', version: 1, filename, pdf: 'AAAA', state });
const square = (offset: number) => [{ x: offset, y: 0 }, { x: offset + 10, y: 0 }, { x: offset + 10, y: 10 }, { x: offset, y: 10 }];
const page: PageInfo = { width: 600, height: 400, transform: [1, 0, 0, -1, 0, 400] };

describe('page raster budget', () => {
  it('keeps the requested zoom for an ordinary page', () => {
    expect(renderScale(842, 595, 1.5, 2)).toBeCloseTo(3);
  });
  it('holds total pixels and each canvas side under the caps for extreme page geometry', () => {
    for (const [width, height] of [[1, 1e7], [1e7, 1], [1e7, 1e7], [14400, 14400], [3, 200_000]]) {
      const scale = renderScale(width, height, 50, 3);
      expect(Math.ceil(width * scale)).toBeLessThanOrEqual(LIMITS.renderSide);
      expect(Math.ceil(height * scale)).toBeLessThanOrEqual(LIMITS.renderSide);
      expect(width * scale * height * scale).toBeLessThanOrEqual(LIMITS.renderPixels);
    }
  });
});

describe('PDF page tree', () => {
  it('counts the pages of an ordinary PDF', async () => {
    const pdf = await PDFDocument.create();
    pdf.addPage(); pdf.addPage(); pdf.addPage();
    expect(checkPageTree(pdf)).toBe(3);
  });
  it('rejects a page tree that reuses a node instead of expanding it', async () => {
    const pdf = await PDFDocument.create();
    pdf.addPage();
    const kids = pdf.catalog.Pages().Kids();
    kids.push(kids.get(0));
    expect(() => checkPageTree(pdf)).toThrow(/damaged page list/);
  });
  it('rejects more pages than the limit before pdf-lib enumerates them', async () => {
    const pdf = await PDFDocument.create();
    const kids = pdf.catalog.Pages().Kids();
    for (let i = 0; i <= LIMITS.pages; i++) kids.push(pdf.context.register(pdf.context.obj({ Type: 'Page' })));
    expect(() => checkPageTree(pdf)).toThrow(/more than 2,000 pages/);
  });
});

describe('PDF annotation budgets', () => {
  const withComments = async (count: number, text = 'Note') => {
    const pdf = await PDFDocument.create();
    const target = pdf.addPage([600, 400]);
    const annots = pdf.context.obj([]) as PDFArray;
    const ref = pdf.context.register(pdf.context.obj({ Type: 'Annot', Subtype: 'Text', Rect: [0, 0, 10, 10], Contents: PDFHexString.fromText(text) }));
    for (let i = 0; i < count; i++) annots.push(ref);
    target.node.set(PDFName.of('Annots'), annots);
    return pdf;
  };
  it('shows an oversized comment truncated and read-only', async () => {
    const [comment] = readPdfComments(await withComments(1, 'x'.repeat(COMMENT_LIMIT + 50)), [page]);
    expect(comment.text).toHaveLength(COMMENT_LIMIT + 1);
    expect(comment.editable).toBe(false);
  });
  it('rejects too many comments, too much comment text and too many annotations', async () => {
    await expect(withComments(LIMITS.pdfComments + 1).then(pdf => readPdfComments(pdf, [page]))).rejects.toThrow(/more than 5,000 comments/);
    await expect(withComments(150, 'x'.repeat(COMMENT_LIMIT)).then(pdf => readPdfComments(pdf, [page]))).rejects.toThrow(/characters of text/);
    await expect(withComments(LIMITS.pdfAnnotations + 1).then(pdf => readPdfComments(pdf, [page]))).rejects.toThrow(/annotations/);
  });
  it('keeps ordinary comments unchanged', async () => {
    const comments = readPdfComments(await withComments(3), [page]);
    expect(comments.map(c => [c.text, c.editable])).toEqual([['Note', true], ['Note', true], ['Note', true]]);
  });
});

describe('DXF comment budgets', () => {
  it('reads ordinary comments', () => {
    expect(readDxfComments(dxf(['First', 'Second'])).comments.map(c => c.text)).toEqual(['First', 'Second']);
  });
  it('rejects too many comments, an oversized comment, and too much comment text', () => {
    expect(() => readDxfComments(dxf(Array(LIMITS.dxfComments + 1).fill('x')))).toThrow(/more than 5,000 comments/);
    expect(() => readDxfComments(dxf(['x'.repeat(COMMENT_LIMIT + 1)]))).toThrow(/longer than 20,000 characters/);
    expect(() => readDxfComments(dxf(Array(101).fill('x'.repeat(COMMENT_LIMIT))))).toThrow(/characters of text/);
  });
});

describe('saved project budgets', () => {
  it('accepts an ordinary project', () => {
    const state = emptyState();
    state.overlays = [{ id: 'a', page: 0, name: 'Room', categoryId: state.categories[0].id, vertices: square(0) }];
    expect(() => validateProject(project(state))).not.toThrow();
  });
  it('rejects an oversized file name', () => {
    expect(() => validateProject(project(emptyState(), 'x'.repeat(LIMITS.filename + 1)))).toThrow(/file name is longer/);
  });
  it('rejects too many room corners in total, even when each room is within its own cap', () => {
    const state = emptyState();
    const vertices = Array.from({ length: 5000 }, (_, i) => ({ x: i, y: i % 2 }));
    state.overlays = Array.from({ length: LIMITS.vertices / 5000 + 1 }, (_, i) => ({ id: String(i), page: 0, name: '', categoryId: state.categories[0].id, vertices }));
    expect(() => validateProject(project(state))).toThrow(/room corners/);
  });
  it('rejects too many callouts, comment changes or comment characters', () => {
    const callouts = emptyState();
    callouts.callouts = Array.from({ length: LIMITS.callouts + 1 }, (_, i) => ({ id: String(i), page: 0, target: { x: 0, y: 0 }, box: { x: 0, y: 0 }, text: 'x' }));
    expect(() => validateProject(project(callouts))).toThrow(/callouts/);
    const change = (i: number, text = 'x') => ({ id: `new:${i}`, kind: 'add' as const, page: 0, point: { x: 0, y: 0 }, author: '', text, date: '2026-01-01' });
    const many = emptyState();
    many.commentChanges = Array.from({ length: LIMITS.commentChanges + 1 }, (_, i) => change(i));
    expect(() => validateProject(project(many))).toThrow(/comment changes/);
    const long = emptyState();
    long.commentChanges = Array.from({ length: 101 }, (_, i) => change(i, 'x'.repeat(COMMENT_LIMIT)));
    expect(() => validateProject(project(long))).toThrow(/characters of comment text/);
  });
  it('words a save-time failure as a save', () => {
    const state = emptyState();
    state.callouts = Array.from({ length: LIMITS.callouts + 1 }, (_, i) => ({ id: String(i), page: 0, target: { x: 0, y: 0 }, box: { x: 0, y: 0 }, text: 'x' }));
    expect(() => checkProjectBudgets(state, 'plan.pdf', 'save')).toThrow(/can save\. Remove some/);
  });
});

import { PDFArray, PDFDict, PDFName, PDFRef, type PDFDocument } from 'pdf-lib';

// Caps on what an opened file may contain. Each one is far above what a real plan
// needs, and low enough that a crafted file fails fast with a clear message
// instead of freezing the window.
export const LIMITS = {
  pages: 2_000,
  pageSize: 1e7, // PDF points per side; matches the coordinate range a project can save.
  renderPixels: 16_000_000,
  renderSide: 16_384, // Largest canvas side that every supported browser engine accepts.
  filename: 255,
  overlays: 10_000,
  vertices: 500_000, // Across all rooms.
  callouts: 2_000,
  commentChanges: 5_000,
  commentText: 2_000_000, // Characters across all comments in one file or project.
  pdfAnnotations: 50_000, // Every annotation, including links and form fields.
  pdfComments: 5_000,
  dxfComments: 5_000,
} as const;

export const formatLimit = (value: number) => value.toLocaleString('en-GB');

/** Scale for the page raster: the requested zoom, held under a total pixel budget and a per-side cap. */
export function renderScale(width: number, height: number, scale: number, devicePixelRatio = 1): number {
  const resolution = Math.min(2, devicePixelRatio || 1);
  return Math.min(
    scale * resolution,
    Math.sqrt(LIMITS.renderPixels / (width * height)),
    LIMITS.renderSide / width,
    LIMITS.renderSide / height,
  );
}

export function checkPageSize(width: number, height: number, index: number) {
  if (!(width >= 1 && height >= 1 && width <= LIMITS.pageSize && height <= LIMITS.pageSize)) {
    throw new Error(`Page ${index + 1} has a size PDF Overlayer cannot display (${Math.round(width)} × ${Math.round(height)} pt).`);
  }
}

export function checkPageCount(count: number) {
  if (count > LIMITS.pages) {
    throw new Error(`This PDF has more than ${formatLimit(LIMITS.pages)} pages, which is more than PDF Overlayer can open. Split it into smaller files first.`);
  }
}

/**
 * Walk pdf-lib's page tree with a visit budget before anything enumerates pages.
 * A shared or looping /Kids entry would otherwise expand a tiny file into millions of pages.
 */
export function checkPageTree(pdf: PDFDocument): number {
  const seen = new Set<PDFRef | PDFDict>();
  let pages = 0;
  const visit = (node: unknown, depth: number) => {
    const dict = node instanceof PDFRef ? pdf.context.lookup(node) : node;
    if (!(dict instanceof PDFDict)) return;
    const key = node instanceof PDFRef ? node : dict;
    if (seen.has(key) || seen.has(dict) || depth > 64) throw new Error('This PDF has a damaged page list. Re-save it from your PDF app and try again.');
    seen.add(key); seen.add(dict);
    const kids = dict.lookup(PDFName.of('Kids'));
    if (dict.lookup(PDFName.of('Type')) === PDFName.of('Page') || !(kids instanceof PDFArray)) { checkPageCount(++pages); return; }
    for (const kid of kids.asArray()) visit(kid, depth + 1);
  };
  visit(pdf.catalog.get(PDFName.of('Pages')), 0);
  return pages;
}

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
  points: 20_000,
  routes: 5_000,
  clouds: 2_000,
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

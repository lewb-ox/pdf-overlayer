import type { EditorState, PageInfo, Point, Vertex } from './model';

export type SheetUnit = 'mm' | 'in';
export const SHEET_UNITS: Record<SheetUnit, { label: string; perPoint: number }> = {
  mm: { label: 'Millimetres', perPoint: 25.4 / 72 },
  in: { label: 'Inches', perPoint: 1 / 72 },
};

export interface DwgExportSettings {
  unit: SheetUnit;
  /** Paper-space coordinate of the sheet's lower-left corner. */
  origin: Point;
  /** Paper-space layout name for each page index that has visible rooms. */
  layouts: Record<number, string>;
}

/** The input format of tools/save_dwg.py. Extra keys are ignored by the tool. */
export interface DwgOverlay {
  layout: string;
  name: string;
  color: string;
  opacity: number;
  vertices: Vertex[];
}

/** Pages with at least one visible room, in page order. */
export const dwgPages = (state: EditorState) =>
  [...new Set(state.overlays.filter(o => !o.hidden).map(o => o.page))].sort((a, b) => a - b);

/**
 * Convert room outlines from the editor's page space (PDF points, y down, as the
 * page is displayed) to paper-space units on the sheet (y up). This assumes the
 * PDF was plotted from the layout at 1:1 with the sheet filling the page.
 */
export function dwgOverlays(state: EditorState, pages: PageInfo[], settings: DwgExportSettings): DwgOverlay[] {
  const k = SHEET_UNITS[settings.unit].perPoint;
  const { x: ox, y: oy } = settings.origin;
  if (!Number.isFinite(ox) || !Number.isFinite(oy)) throw new Error('Enter numbers for the sheet origin.');
  const round = (value: number) => Math.round(value * 1e6) / 1e6;
  return state.overlays.filter(o => !o.hidden).map(o => {
    const page = pages[o.page];
    if (!page) throw new Error(`Room “${o.name}” is on a page that is missing from the PDF.`);
    const layout = settings.layouts[o.page]?.trim();
    if (!layout) throw new Error(`Enter a layout name for page ${o.page + 1}.`);
    const category = state.categories.find(c => c.id === o.categoryId);
    if (!category) throw new Error(`Room “${o.name}” has no colour category.`);
    const map = (p: Point): Point => ({ x: round(ox + p.x * k), y: round(oy + (page.height - p.y) * k) });
    return {
      layout, name: o.name, color: category.color.toLowerCase(), opacity: category.opacity,
      vertices: o.vertices.map(v => ({ ...map(v), ...(v.control ? { control: map(v.control) } : {}) })),
    };
  });
}

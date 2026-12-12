import { CALLOUT_INK, calloutLayout } from './callouts';
import { CLOUD_COLOR, cloudOutline, cloudTag } from './clouds';
import { roomMarkerPosition, roomNumbers, type EditorState, type PageInfo, type Point } from './model';
import { DEFAULT_POINT_TYPES, pointAttributes, pointBadgeText } from './points';
import { attributeLayout, commandsToPolylines, placeSymbol } from './symbols';
import { DEFAULT_ROUTE_TYPES } from './routes';
import { flatten } from './schedule';

/**
 * Where DXF coordinates come from. Sheet units put the overlays on the printed sheet,
 * so they line up with a layout plotted 1:1. Real-world millimetres use the page scale,
 * so they line up with the model space of the drawing the PDF came from.
 */
export type DxfUnits = 'sheet-mm' | 'sheet-in' | 'real-mm';
export const DXF_UNITS: Record<DxfUnits, string> = {
  'sheet-mm': 'Sheet mm (paper space)',
  'sheet-in': 'Sheet inches (paper space)',
  'real-mm': 'Real-world mm (model space)',
};
export interface DxfSettings { units: DxfUnits; origin: Point }

/** AutoCAD colour index (ACI) palette, approximated, for picking the nearest colour to each overlay. */
const ACI: [number, number, number][] = (() => {
  const palette: [number, number, number][] = [[0, 0, 0], [255, 0, 0], [255, 255, 0], [0, 255, 0], [0, 255, 255], [0, 0, 255], [255, 0, 255], [255, 255, 255], [128, 128, 128], [192, 192, 192]];
  for (let i = 10; i < 250; i++) {
    const hue = Math.floor((i - 10) / 10) * 15, step = (i - 10) % 10;
    const value = [1, 0.8, 0.6, 0.5, 0.3][Math.floor(step / 2)], saturation = step % 2 ? 0.5 : 1;
    const f = (n: number) => { const k = (n + hue / 60) % 6; return Math.round(255 * value * (1 - saturation * Math.max(0, Math.min(k, 4 - k, 1)))); };
    palette.push([f(5), f(3), f(1)]);
  }
  return palette;
})();
export function nearestAci(hex: string) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  let best = 1, distance = Infinity;
  // Skip 7 (black or white by background) and the greys so overlays keep a hue where they have one.
  for (let i = 1; i < 250; i++) {
    if (i === 7) continue;
    const [pr, pg, pb] = ACI[i];
    const d = (pr - r) ** 2 * 0.3 + (pg - g) ** 2 * 0.59 + (pb - b) ** 2 * 0.11;
    if (d < distance) { distance = d; best = i; }
  }
  return best;
}

/** A layer name AutoCAD R12 accepts: letters, digits, $, - and _, at most 31 characters. */
export function layerName(prefix: string, label: string) {
  const clean = label.normalize('NFKD').toUpperCase().replace(/[^A-Z0-9$_-]+/g, '_').replace(/^_+|_+$/g, '');
  return `${prefix}${clean ? `-${clean}` : ''}`.slice(0, 31);
}
/** DXF text, with characters outside ASCII written as AutoCAD \U+ escapes. */
const dxfText = (value: string) => [...value.replace(/[\r\n]+/g, ' ')].map(char => {
  const code = char.codePointAt(0)!;
  return code >= 32 && code < 127 ? char : code > 0xffff ? '?' : `\\U+${code.toString(16).toUpperCase().padStart(4, '0')}`;
}).join('');

/** The overlays on one page as a DXF (AutoCAD R12, text), on layers by kind and category. */
export function overlayDxf(state: EditorState, pages: PageInfo[], pageIndex: number, settings: DxfSettings): string {
  const info = pages[pageIndex];
  if (!info) throw new Error('That page is missing from the PDF.');
  let k: number, ox = 0, oy = 0;
  if (settings.units === 'real-mm') {
    const scale = state.scales?.[pageIndex];
    if (!scale) throw new Error(`Set a page scale for page ${pageIndex + 1} first, or choose sheet units.`);
    k = scale.metresPerPoint * 1000;
  } else {
    k = settings.units === 'sheet-mm' ? 25.4 / 72 : 1 / 72;
    ({ x: ox, y: oy } = settings.origin);
    if (!Number.isFinite(ox) || !Number.isFinite(oy)) throw new Error('Enter numbers for the sheet origin.');
  }
  const num = (value: number) => String(Math.round(value * 1e6) / 1e6);
  const map = (p: Point) => ({ x: ox + p.x * k, y: oy + (info.height - p.y) * k });

  const layers = new Map<string, { color: number; linetype: string }>();
  const linetypes = new Map<string, number[]>();
  const layer = (name: string, color: string, linetype = 'CONTINUOUS') => {
    if (!layers.has(name)) layers.set(name, { color: nearestAci(color), linetype });
    return name;
  };
  const out: string[] = [];
  const pair = (code: number, value: string | number) => { out.push(String(code), typeof value === 'number' ? num(value) : value); };
  const polyline = (layerName: string, points: Point[], closed: boolean) => {
    if (points.length < 2) return;
    pair(0, 'POLYLINE'); pair(8, layerName); pair(66, '1'); pair(10, 0); pair(20, 0); pair(30, 0); pair(70, closed ? '1' : '0');
    for (const point of points) { const p = map(point); pair(0, 'VERTEX'); pair(8, layerName); pair(10, p.x); pair(20, p.y); pair(30, 0); }
    pair(0, 'SEQEND'); pair(8, layerName);
  };
  const line = (layerName: string, a: Point, b: Point) => {
    const p = map(a), q = map(b);
    pair(0, 'LINE'); pair(8, layerName); pair(10, p.x); pair(20, p.y); pair(30, 0); pair(11, q.x); pair(21, q.y); pair(31, 0);
  };
  /** Text centred on a point, or left-aligned on its baseline. */
  const text = (layerName: string, value: string, at: Point, size: number, centred = false) => {
    if (!value.trim()) return;
    const p = map(at);
    pair(0, 'TEXT'); pair(8, layerName); pair(10, p.x); pair(20, p.y); pair(30, 0); pair(40, size * k); pair(1, dxfText(value));
    if (centred) { pair(72, '1'); pair(73, '2'); pair(11, p.x); pair(21, p.y); pair(31, 0); }
  };

  const numbers = roomNumbers(state.overlays);
  for (const room of state.overlays.filter(o => o.page === pageIndex && !o.hidden)) {
    const category = state.categories.find(c => c.id === room.categoryId);
    if (!category) continue;
    const name = layer(layerName('PDFO-ROOM', category.label), category.color);
    polyline(name, flatten(room.vertices), true);
    const label = layer('PDFO-ROOM-NUMBERS', CALLOUT_INK);
    text(label, String(numbers.get(room.id) ?? ''), room.labelPosition ?? roomMarkerPosition(room.vertices), 9, true);
  }
  const routeTypes = state.routeTypes ?? DEFAULT_ROUTE_TYPES;
  for (const route of state.routes?.filter(r => r.page === pageIndex) ?? []) {
    const type = routeTypes.find(t => t.id === route.typeId);
    if (!type) continue;
    const linetype = type.dash.length ? layerName('PDFO', type.label) : 'CONTINUOUS';
    if (type.dash.length) linetypes.set(linetype, type.dash);
    polyline(layer(layerName('PDFO-ROUTE', type.label), type.color, linetype), route.vertices, false);
  }
  const pointTypes = state.pointTypes ?? DEFAULT_POINT_TYPES;
  for (const point of state.points?.filter(p => p.page === pageIndex) ?? []) {
    const type = pointTypes.find(t => t.id === point.typeId);
    if (!type) continue;
    const name = layer(layerName('PDFO-POINT', type.code), type.color);
    const symbol = type.symbolId ? state.symbols?.[type.symbolId] : undefined;
    if (!symbol) { text(name, pointBadgeText(type, point.quantity), point.position, 8, true); continue; }
    // Symbols become linework; filled areas are outlined, as R12 has no solid fill for curves.
    const placement = { position: point.position, rotation: point.rotation, size: point.size };
    const placed = placeSymbol(symbol, placement);
    for (const path of placed.paths) for (const piece of commandsToPolylines(path.commands)) polyline(name, piece.points, piece.closed);
    for (const t of placed.texts) text(name, t.text, { x: t.x, y: t.y - t.size * 0.35 }, t.size, true);
    for (const t of attributeLayout(pointAttributes(point), placement)) {
      if (t.anchor === 'middle') text(name, t.text, { x: t.x, y: t.y - t.size * 0.35 }, t.size, true);
      else text(name, t.text, { x: t.x, y: t.y }, t.size);
    }
  }
  for (const note of state.callouts?.filter(c => c.page === pageIndex) ?? []) {
    const layout = calloutLayout(note, info);
    const name = layer('PDFO-CALLOUTS', CALLOUT_INK);
    line(name, layout.start, layout.target);
    polyline(name, layout.arrow, true);
    polyline(name, [{ x: layout.x, y: layout.y }, { x: layout.x + layout.width, y: layout.y }, { x: layout.x + layout.width, y: layout.y + layout.height }, { x: layout.x, y: layout.y + layout.height }], true);
    for (const row of layout.lines) text(name, row.text, { x: row.x, y: row.y }, layout.size);
  }
  for (const cloud of state.clouds?.filter(c => c.page === pageIndex) ?? []) {
    const name = layer('PDFO-REVISION-CLOUDS', CLOUD_COLOR);
    polyline(name, cloudOutline(cloud), true);
    if (cloud.revision) {
      const tag = cloudTag(cloud);
      polyline(name, tag.triangle, true);
      text(name, cloud.revision, { x: tag.x, y: tag.baseline - tag.size * 0.35 }, tag.size, true);
    }
  }
  if (!out.length) throw new Error(`There is nothing to export on page ${pageIndex + 1}.`);

  const head: string[] = [];
  const h = (code: number, value: string | number) => head.push(String(code), typeof value === 'number' ? num(value) : value);
  h(0, 'SECTION'); h(2, 'HEADER'); h(9, '$ACADVER'); h(1, 'AC1009'); h(9, '$DWGCODEPAGE'); h(3, 'ANSI_1252');
  h(9, '$MEASUREMENT'); h(70, settings.units === 'sheet-in' ? '0' : '1'); h(0, 'ENDSEC');
  h(0, 'SECTION'); h(2, 'TABLES');
  h(0, 'TABLE'); h(2, 'LTYPE'); h(70, String(linetypes.size + 1));
  h(0, 'LTYPE'); h(2, 'CONTINUOUS'); h(70, '0'); h(3, 'Solid line'); h(72, '65'); h(73, '0'); h(40, 0);
  for (const [name, dash] of linetypes) {
    // Dashes are in PDF points on the plan; scale them to the output units. Gaps are negative in DXF.
    const elements = dash.length % 2 ? [...dash, ...dash] : dash;
    h(0, 'LTYPE'); h(2, name); h(70, '0'); h(3, `PDF Overlayer ${name}`); h(72, '65'); h(73, String(elements.length));
    h(40, elements.reduce((sum, n) => sum + n, 0) * k);
    elements.forEach((n, i) => h(49, (i % 2 ? -n : n) * k));
  }
  h(0, 'ENDTAB');
  h(0, 'TABLE'); h(2, 'LAYER'); h(70, String(layers.size));
  for (const [name, { color, linetype }] of layers) { h(0, 'LAYER'); h(2, name); h(70, '0'); h(62, String(color)); h(6, linetype); }
  h(0, 'ENDTAB'); h(0, 'ENDSEC');
  h(0, 'SECTION'); h(2, 'ENTITIES');
  return [...head, ...out, '0', 'ENDSEC', '0', 'EOF'].join('\r\n') + '\r\n';
}

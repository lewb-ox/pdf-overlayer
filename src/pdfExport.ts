import { PDFDocument, rgb, degrees, BlendMode, LineCapStyle, type PDFImage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import fontUrl from '@fontsource/dm-sans/files/dm-sans-latin-400-normal.woff?url';
import boldFontUrl from '@fontsource/dm-sans/files/dm-sans-latin-600-normal.woff?url';
import { applyPdfComments } from './pdfComments';
import { hexRgb } from './pdf';
import { buildSchedule, type Schedule } from './schedule';
import { DEFAULT_ROUTE_TYPES, ROUTE_WIDTH } from './routes';
import { formatArea, formatLength } from './measure';
import { pdfLayers } from './pdfLayers';
import { attributeLayout, commandsToPath, placeSymbol, type Placement, type SymbolAttributes, type SymbolDef } from './symbols';
import { CLOUD_COLOR, CLOUD_WIDTH, cloudOutline, cloudTag } from './clouds';
import { HATCH_WIDTH, hatchPath, hatchSegments, patternFor } from './patterns';
import { flatten } from './schedule';
import { issueLines, legendText, measureLegendText, wrapText } from './legend';
import type { PDFPage } from 'pdf-lib';
import { badgeBox, DEFAULT_POINT_TYPES, pointAttributes, pointBadgeLayout, pointBadgeText, roundedRect } from './points';
import { CALLOUT_INK, calloutLayout } from './callouts';
import { defaultLegendTitle, getLegend, inverseMatrix, legendLayout, pathData, roomMarkerPosition, roomNumbers, transformPoint, type EditorState, type PageInfo, type Point } from './model';

let embeddedFontBytes: Promise<ArrayBuffer[]> | undefined;
export async function exportPdf(source: Uint8Array, state: EditorState, pages: PageInfo[], filename = 'Plan overlay'): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(source);
  applyPdfComments(pdf, pages, state.commentChanges);
  pdf.registerFontkit(fontkit);
  embeddedFontBytes ??= Promise.all([fontUrl, boldFontUrl].map(url => fetch(url).then(r => {
    if (!r.ok) throw new Error('Could not load the legend fonts. Reload the app and try again.');
    return r.arrayBuffer();
  }))).catch(error => { embeddedFontBytes = undefined; throw error; });
  const fonts = await Promise.all((await embeddedFontBytes).map(bytes => pdf.embedFont(bytes, { subset: true })));
  // Use the same loaded text metrics for wrapping in the preview and export.
  await Promise.all([document.fonts.load('400 12px "DM Sans"'), document.fonts.load('600 14px "DM Sans"')]);
  const supported = fonts.map(font => new Set(font.getCharacterSet()));
  const images = new Map<string, Promise<TextImage>>();
  // The embedded font only covers Latin text. Draw any other line as a sharp image
  // using the browser's fallback fonts, the same fonts the on-screen preview uses.
  const textImage = (value: string, color: string, weight: 400 | 600) => {
    const key = `${weight}|${color}|${value}`;
    let image = images.get(key);
    if (!image) { image = rasterText(pdf, value, color, weight); images.set(key, image); }
    return image;
  };
  const title = defaultLegendTitle(filename);
  const layer = pdfLayers(pdf);
  const numbers = roomNumbers(state.overlays);
  for (const [index, info] of pages.entries()) {
    const page = pdf.getPage(index);
    const inverse = inverseMatrix(info.transform);
    const unit = Math.hypot(inverse[0], inverse[1]);
    const rotation = degrees(Math.atan2(inverse[1], inverse[0]) * 180 / Math.PI);
    const toPdf = (p: Point) => transformPoint(p, inverse);
    // drawSvgPath flips SVG's y-axis. Negate mapped PDF y to cancel that flip.
    const forSvg = (p: Point) => { const mapped = toPdf(p); return { x: mapped.x, y: -mapped.y }; };
    const text = async (value: string, x: number, baseline: number, size: number, color: string, bold = false, centered = false, rightAligned = false) => {
      const font = fonts[bold ? 1 : 0];
      if ([...value].every(char => supported[bold ? 1 : 0].has(char.codePointAt(0)!))) {
        const offset = centered ? font.widthOfTextAtSize(value, size) / 2 : rightAligned ? font.widthOfTextAtSize(value, size) : 0;
        const point = toPdf({ x: x - offset, y: baseline });
        page.drawText(value, { x: point.x, y: point.y, font, size: size * unit,
          rotate: rotation, color: hexRgb(color) });
        return;
      }
      const image = await textImage(value, color, bold ? 600 : 400);
      const scale = size / RASTER_SIZE;
      const offset = centered ? image.textWidth * scale / 2 : rightAligned ? image.textWidth * scale : 0;
      // drawImage anchors the bottom-left corner, which is the bottom of the line box on screen.
      const origin = toPdf({ x: x - offset - RASTER_PAD * scale, y: baseline + (image.height - image.baseline) * scale });
      page.drawImage(image.image, { ...origin, width: image.width * scale * unit, height: image.height * scale * unit, rotate: rotation });
    };
    const rect = (x: number, y: number, w: number, h: number, fill: string, opacity = 1, border?: string, stroke = 1) => {
      page.drawSvgPath(pathData([{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }], true, forSvg), {
        x: 0, y: 0, color: hexRgb(fill), opacity,
        ...(border ? { borderColor: hexRgb(border), borderWidth: stroke * unit } : {}),
      });
    };
    const numberBadge = async (number: number, x: number, y: number, radius: number, color: string) => {
      const point = toPdf({ x, y });
      page.drawCircle({ x: point.x, y: point.y, size: radius * unit, color: rgb(1, 1, 1), borderColor: hexRgb(color), borderWidth: radius * 0.22 * unit });
      const size = radius * (String(number).length === 1 ? 1.2 : String(number).length === 2 ? 1.05 : String(number).length === 3 ? 0.82 : 0.65);
      await text(String(number), x, y + size * 0.34, size, '#222222', true, true);
    };
    // A placed point's badge, drawn the same way as on screen.
    const badge = async (box: ReturnType<typeof badgeBox>, label: string, color: string) => {
      page.drawSvgPath(pathData(roundedRect(box.x, box.y, box.width, box.height, box.height / 2), true, forSvg), {
        x: 0, y: 0, color: rgb(1, 1, 1), borderColor: hexRgb(color), borderWidth: box.stroke * unit,
      });
      await text(label, box.textX, box.baseline, box.fontSize, color, true, true);
    };
    const drawSymbol = async (symbol: SymbolDef, placement: Placement, color: string, attributes?: SymbolAttributes) => {
      const placed = placeSymbol(symbol, placement);
      const ink = hexRgb(color);
      for (const path of placed.paths) {
        page.drawSvgPath(commandsToPath(path.commands, forSvg), {
          x: 0, y: 0, borderColor: ink, borderWidth: placed.stroke * unit, borderLineCap: LineCapStyle.Round, ...(path.fill ? { color: ink } : {}),
        });
      }
      for (const t of placed.texts) await text(t.text, t.x, t.y, t.size, color, false, t.anchor === 'middle', t.anchor === 'end');
      if (attributes) for (const t of attributeLayout(attributes, placement)) await text(t.text, t.x, t.y, t.size, color, true, t.anchor === 'middle');
    };
    // Hatching for black and white printing, drawn in the category colour.
    const hatch = (polygon: Point[], categoryId: string, color: string, scale = 1) => {
      const { pattern, spacing } = patternFor(state.categories, categoryId);
      const d = hatchPath(hatchSegments(polygon, pattern, spacing * scale), forSvg);
      if (d) page.drawSvgPath(d, { x: 0, y: 0, borderColor: hexRgb(color), borderWidth: HATCH_WIDTH * scale * unit, borderLineCap: LineCapStyle.Butt });
    };
    const visibleRooms = state.overlays.filter(o => o.page === index && !o.hidden && state.categories.some(c => c.id === o.categoryId));
    if (visibleRooms.length) await layer(page, 'Rooms', async () => {
      for (const overlay of visibleRooms) {
        const category = state.categories.find(c => c.id === overlay.categoryId)!;
        page.drawSvgPath(pathData(overlay.vertices, true, forSvg), {
          x: 0, y: 0, color: hexRgb(category.color), opacity: category.opacity,
          borderColor: hexRgb(category.color), borderWidth: 0.6 * unit,
          borderOpacity: Math.min(1, category.opacity + 0.25), blendMode: BlendMode.Multiply,
        });
        if (state.patterns) hatch(flatten(overlay.vertices), category.id, category.color);
      }
      // Draw numbers after all fills so an overlapping room cannot obscure a marker.
      for (const overlay of visibleRooms) {
        const point = overlay.labelPosition ?? roomMarkerPosition(overlay.vertices);
        const category = state.categories.find(c => c.id === overlay.categoryId)!;
        await numberBadge(numbers.get(overlay.id)!, point.x, point.y, 8.5, category.color);
      }
    });
    // Routes go under points and callouts, above the room fills.
    const routeTypes = new Map((state.routeTypes ?? DEFAULT_ROUTE_TYPES).map(type => [type.id, type]));
    const polyline = (vertices: Point[], color: string, dash: number[], thickness: number) =>
      page.drawSvgPath(pathData(vertices, false, forSvg), { x: 0, y: 0, borderColor: hexRgb(color), borderWidth: thickness * unit,
        ...(dash.length ? { borderDashArray: dash.map(n => n * unit) } : {}), borderLineCap: LineCapStyle.Butt });
    const pageRoutes = state.routes?.filter(r => r.page === index && routeTypes.has(r.typeId)) ?? [];
    if (pageRoutes.length) await layer(page, 'Routes', () => {
      for (const route of pageRoutes) {
        const type = routeTypes.get(route.typeId)!;
        polyline(route.vertices, type.color, type.dash, ROUTE_WIDTH);
      }
    });
    const types = new Map((state.pointTypes ?? DEFAULT_POINT_TYPES).map(type => [type.id, type]));
    const pagePoints = state.points?.filter(p => p.page === index && types.has(p.typeId)) ?? [];
    if (pagePoints.length) await layer(page, 'Points', async () => {
      for (const point of pagePoints) {
        const type = types.get(point.typeId)!;
        const symbol = type.symbolId ? state.symbols?.[type.symbolId] : undefined;
        if (symbol) { await drawSymbol(symbol, { position: point.position, rotation: point.rotation, size: point.size }, type.color, pointAttributes(point)); continue; }
        const label = pointBadgeText(type, point.quantity);
        await badge(pointBadgeLayout(label, point.position, info), label, type.color);
      }
    });
    const pageClouds = state.clouds?.filter(cloud => cloud.page === index) ?? [];
    if (pageClouds.length) await layer(page, 'Revision clouds', async () => {
      const color = hexRgb(CLOUD_COLOR);
      for (const cloud of pageClouds) {
        page.drawSvgPath(pathData(cloudOutline(cloud), true, forSvg), { x: 0, y: 0, borderColor: color, borderWidth: CLOUD_WIDTH * unit });
        if (!cloud.revision) continue;
        const tag = cloudTag(cloud);
        page.drawSvgPath(pathData(tag.triangle, true, forSvg), { x: 0, y: 0, color: rgb(1, 1, 1), borderColor: color, borderWidth: CLOUD_WIDTH * unit });
        await text(cloud.revision, tag.x, tag.baseline, tag.size, CLOUD_COLOR, true, true);
      }
    });
    const legend = getLegend(state, index, info, title);
    const layout = legendLayout(info, state, index, title);
    if (legend.visible && (layout.groups.length || layout.points.length || layout.routes.length)) {
      if (layout.height > info.height) throw new Error(`The legend is too tall for page ${index + 1}. Shorten its text, reduce its room entries, or hide the legend on this page.`);
      const { x, y } = legend;
      const s = layout.scale;
      await layer(page, 'Legend', async () => {
        rect(x, y, layout.width, layout.height, '#FFFFFF');
        for (const item of layout.items) {
          if (item.type === 'text') await text(item.text, x + item.x * s, y + item.y * s, item.size * s, item.color, item.weight === 600);
          else if (item.type === 'number') await numberBadge(item.number, x + item.x * s, y + item.y * s, item.radius * s, item.color);
          else if (item.type === 'line') polyline([{ x: x + item.x * s, y: y + item.y * s }, { x: x + (item.x + item.width) * s, y: y + item.y * s }], item.color, item.dash.map(n => n * s), 2 * s);
          else if (item.type === 'badge') await badge(badgeBox(item.text, x + item.x * s, y + item.y * s, item.size * s), item.text, item.color);
          else if (item.type === 'symbol') await drawSymbol(item.symbol, { position: { x: x + item.x * s, y: y + item.y * s }, size: item.size * s }, item.color);
          else if (item.type === 'rule') rect(x + item.x * s, y + item.y * s, item.width * s, 0.6 * s, '#BBBBBB');
          else {
            const [left, top, w, h] = [x + item.x * s, y + item.y * s, item.width * s, item.height * s];
            rect(left, top, w, h, item.category.color, item.category.opacity, item.category.color, 1.4 * s);
            if (state.patterns) hatch([{ x: left, y: top }, { x: left + w, y: top }, { x: left + w, y: top + h }, { x: left, y: top + h }], item.category.id, item.category.color, s * 0.6);
          }
        }
      });
    }
    const pageCallouts = state.callouts?.filter(note => note.page === index) ?? [];
    if (pageCallouts.length) await layer(page, 'Callouts', async () => {
      for (const note of pageCallouts) {
        const layout = calloutLayout(note, info);
        const color = hexRgb(CALLOUT_INK);
        page.drawLine({ start: toPdf(layout.start), end: toPdf(layout.target), thickness: layout.stroke * unit, color });
        page.drawSvgPath(pathData(layout.arrow, true, forSvg), { x: 0, y: 0, color });
        rect(layout.x, layout.y, layout.width, layout.height, '#FFFFFF', 1, CALLOUT_INK, layout.stroke);
        for (const line of layout.lines) {
          if (!line.text) continue;
          await text(line.text, line.x, line.y, layout.size, CALLOUT_INK);
        }
      }
    });
  }
  if (state.scheduleInPdf) {
    const schedule = buildSchedule(state);
    if (schedule.rows.length || schedule.emptyRooms.length || schedule.routes.length) {
      const heading = legendText(state, 0, 'title', title);
      await appendSchedule(pdf, schedule, heading, issueLines(state), async (page, value, x, y, size, bold, color) => {
        const font = fonts[bold ? 1 : 0];
        if ([...value].every(char => supported[bold ? 1 : 0].has(char.codePointAt(0)!))) {
          page.drawText(value, { x, y: page.getHeight() - y, font, size, color: hexRgb(color) });
          return;
        }
        const image = await textImage(value, color, bold ? 600 : 400);
        const scale = size / RASTER_SIZE;
        page.drawImage(image.image, { x: x - RASTER_PAD * scale, y: page.getHeight() - y - (image.height - image.baseline) * scale, width: image.width * scale, height: image.height * scale });
      });
    }
  }
  pdf.setProducer('PDF Overlayer');
  return pdf.save();
}

interface TextImage { image: PDFImage; width: number; height: number; baseline: number; textWidth: number }
// Text is rasterised at this CSS pixel size, then scaled to the drawn size.
const RASTER_SIZE = 12, RASTER_PAD = 2, RASTER_RESOLUTION = 4;
async function rasterText(pdf: PDFDocument, value: string, color: string, weight: 400 | 600): Promise<TextImage> {
  const canvas = document.createElement('canvas');
  const font = `${weight} ${RASTER_SIZE}px "DM Sans", sans-serif`;
  let ctx = canvas.getContext('2d')!;
  ctx.font = font;
  const metrics = ctx.measureText(value);
  const textWidth = metrics.width;
  // Leave room for tall scripts and descenders, and for glyphs that overhang their advance.
  const ascent = Math.max(RASTER_SIZE * 1.1, metrics.actualBoundingBoxAscent + 1);
  const descent = Math.max(RASTER_SIZE * 0.5, metrics.actualBoundingBoxDescent + 1);
  const width = Math.ceil(Math.max(textWidth, metrics.actualBoundingBoxRight) + RASTER_PAD * 2);
  const height = Math.ceil(ascent + descent), baseline = ascent;
  canvas.width = width * RASTER_RESOLUTION; canvas.height = height * RASTER_RESOLUTION;
  ctx = canvas.getContext('2d')!;
  ctx.scale(RASTER_RESOLUTION, RASTER_RESOLUTION);
  ctx.font = font;
  ctx.textAlign = 'left';
  ctx.fillStyle = color;
  ctx.fillText(value, RASTER_PAD, baseline);
  const image = await pdf.embedPng(canvas.toDataURL());
  return { image, width, height, baseline, textWidth };
}

type DrawText = (page: PDFPage, value: string, x: number, y: number, size: number, bold: boolean, color: string) => Promise<void>;
// A4 landscape, in PDF points. Coordinates below run from the top of the page.
const SHEET = { width: 841.89, height: 595.28, margin: 36 };
const COLUMNS = [
  { key: 'page', label: 'Page', width: 34 },
  { key: 'number', label: 'No.', width: 30 },
  { key: 'room', label: 'Room', width: 170 },
  { key: 'type', label: 'Point', width: 140 },
  { key: 'quantity', label: 'Qty', width: 32 },
  { key: 'height', label: 'Mounting height', width: 110 },
  { key: 'notes', label: 'Notes', width: 0 },
] as const;

/** Adds the point schedule as A4 landscape pages at the end of the exported PDF. */
async function appendSchedule(pdf: PDFDocument, schedule: Schedule, title: string, issue: string[], text: DrawText) {
  const ink = '#222222', muted = '#666666', line = rgb(0.8, 0.8, 0.8);
  const notesWidth = SHEET.width - SHEET.margin * 2 - COLUMNS.reduce((sum, column) => sum + column.width, 0);
  const width = (key: string) => key === 'notes' ? notesWidth : COLUMNS.find(column => column.key === key)!.width;
  const size = 8.5, lineHeight = 11;
  const sheets: PDFPage[] = [];
  let page!: PDFPage, y = 0, section = 'Points by room';
  const rule = (at: number, thickness = 0.5) => page.drawLine({ start: { x: SHEET.margin, y: SHEET.height - at }, end: { x: SHEET.width - SHEET.margin, y: SHEET.height - at }, thickness, color: line });
  const newSheet = async (subtitle: string) => {
    page = pdf.addPage([SHEET.width, SHEET.height]);
    sheets.push(page);
    await text(page, 'Schedule', SHEET.margin, SHEET.margin + 12, 14, true, ink);
    await text(page, title, SHEET.margin, SHEET.margin + 28, 9, false, muted);
    for (const [i, value] of issue.entries()) await text(page, value, SHEET.width - SHEET.margin - measureLegendText(value, 7.5, i === 0 ? 600 : 400), SHEET.margin + 12 + i * 10, 7.5, i === 0, muted);
    y = SHEET.margin + 52;
    await text(page, subtitle, SHEET.margin, y, 10, true, ink);
    y += 8;
  };
  let labels: Record<string, string> = {};
  const header = async () => {
    let x = SHEET.margin;
    y += 12;
    for (const column of COLUMNS) { await text(page, labels[column.key] ?? column.label, x, y, 7.5, true, muted); x += width(column.key); }
    y += 5; rule(y, 0.8); y += 3;
  };
  const tableRow = async (cells: Record<string, string>) => {
    const lines = Object.fromEntries(COLUMNS.map(column => [column.key, wrapText(cells[column.key] ?? '', width(column.key) - 8, size, 400)]));
    const height = Math.max(...Object.values(lines).map(l => l.length)) * lineHeight + 5;
    if (y + height > SHEET.height - SHEET.margin) { await newSheet(`${section} (continued)`); await header(); }
    let x = SHEET.margin;
    for (const column of COLUMNS) {
      for (const [i, value] of lines[column.key].entries()) if (value) await text(page, value, x, y + 9 + i * lineHeight, size, column.key === 'type', ink);
      x += width(column.key);
    }
    y += height; rule(y);
  };

  const withArea = (room: string, area?: number) => area === undefined ? room : `${room} · ${formatArea(area)}`;
  await newSheet('Points by room');
  await header();
  for (const row of schedule.rows) await tableRow({
    page: String(row.page + 1), number: row.roomNumber ? String(row.roomNumber) : '', room: withArea(row.room, row.roomArea),
    type: `${row.type.code}  ${row.type.label}`, quantity: String(row.quantity), height: row.mountingHeight, notes: row.notes,
  });
  for (const r of schedule.emptyRooms) await tableRow({ page: String(r.page + 1), number: String(r.roomNumber), room: withArea(r.room, r.roomArea), type: 'No points', quantity: '', height: '', notes: '' });
  if (schedule.routes.length) {
    section = 'Routes';
    labels = { number: '', room: '', type: 'Route', quantity: '', height: 'Length' };
    if (y + 60 > SHEET.height - SHEET.margin) await newSheet(section);
    else { y += 24; await text(page, section, SHEET.margin, y, 10, true, ink); y += 8; }
    await header();
    for (const r of schedule.routes) await tableRow({
      page: String(r.page + 1), type: r.type.label, height: r.metres === undefined ? 'No page scale' : formatLength(r.metres), notes: r.notes,
    });
  }

  // Totals for the whole project.
  const needed = 40 + (schedule.totals.length + schedule.routeTotals.length) * 14;
  if (y + needed > SHEET.height - SHEET.margin) await newSheet('Totals');
  else { y += 24; await text(page, 'Totals', SHEET.margin, y, 10, true, ink); y += 6; }
  for (const { type, count } of schedule.totals) {
    y += 14;
    await text(page, type.code, SHEET.margin, y, size, true, type.color);
    await text(page, type.label, SHEET.margin + 64, y, size, false, ink);
    await text(page, String(count), SHEET.margin + 240, y, size, true, ink);
  }
  for (const { type, count, metres, unmeasured } of schedule.routeTotals) {
    y += 14;
    page.drawLine({ start: { x: SHEET.margin, y: SHEET.height - y + 3 }, end: { x: SHEET.margin + 48, y: SHEET.height - y + 3 }, thickness: ROUTE_WIDTH, color: hexRgb(type.color), dashArray: type.dash });
    await text(page, type.label, SHEET.margin + 64, y, size, false, ink);
    const measured = count - unmeasured;
    const value = measured ? formatLength(metres) + (unmeasured ? ` + ${unmeasured} unmeasured` : '') : `${count} route${count === 1 ? '' : 's'}, no page scale`;
    await text(page, value, SHEET.margin + 240, y, size, true, ink);
  }
  for (const [i, sheet] of sheets.entries()) {
    page = sheet;
    const label = `Schedule sheet ${i + 1} of ${sheets.length}`;
    await text(sheet, label, SHEET.width - SHEET.margin - measureLegendText(label, 7, 400), SHEET.height - SHEET.margin + 14, 7, false, muted);
  }
}

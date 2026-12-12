import { PDFDocument, rgb, degrees, BlendMode, type PDFImage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import fontUrl from '@fontsource/dm-sans/files/dm-sans-latin-400-normal.woff?url';
import boldFontUrl from '@fontsource/dm-sans/files/dm-sans-latin-600-normal.woff?url';
import { applyPdfComments } from './pdfComments';
import { hexRgb } from './pdf';
import { badgeBox, DEFAULT_POINT_TYPES, pointBadgeLayout, pointBadgeText, roundedRect } from './points';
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
  const numbers = roomNumbers(state.overlays);
  for (const [index, info] of pages.entries()) {
    const page = pdf.getPage(index);
    const inverse = inverseMatrix(info.transform);
    const unit = Math.hypot(inverse[0], inverse[1]);
    const rotation = degrees(Math.atan2(inverse[1], inverse[0]) * 180 / Math.PI);
    const toPdf = (p: Point) => transformPoint(p, inverse);
    // drawSvgPath flips SVG's y-axis. Negate mapped PDF y to cancel that flip.
    const forSvg = (p: Point) => { const mapped = toPdf(p); return { x: mapped.x, y: -mapped.y }; };
    const text = async (value: string, x: number, baseline: number, size: number, color: string, bold = false, centered = false) => {
      const font = fonts[bold ? 1 : 0];
      if ([...value].every(char => supported[bold ? 1 : 0].has(char.codePointAt(0)!))) {
        const offset = centered ? font.widthOfTextAtSize(value, size) / 2 : 0;
        const point = toPdf({ x: x - offset, y: baseline });
        page.drawText(value, { x: point.x, y: point.y, font, size: size * unit,
          rotate: rotation, color: hexRgb(color) });
        return;
      }
      const image = await textImage(value, color, bold ? 600 : 400);
      const scale = size / RASTER_SIZE;
      const offset = centered ? image.textWidth * scale / 2 : 0;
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
    const visibleRooms = state.overlays.filter(o => o.page === index && !o.hidden);
    for (const overlay of visibleRooms) {
      const category = state.categories.find(c => c.id === overlay.categoryId);
      if (!category) continue;
      page.drawSvgPath(pathData(overlay.vertices, true, forSvg), {
        x: 0, y: 0, color: hexRgb(category.color), opacity: category.opacity,
        borderColor: hexRgb(category.color), borderWidth: 0.6 * unit,
        borderOpacity: Math.min(1, category.opacity + 0.25), blendMode: BlendMode.Multiply,
      });
    }
    // Draw numbers after all fills so an overlapping room cannot obscure a marker.
    for (const overlay of visibleRooms) {
      const point = overlay.labelPosition ?? roomMarkerPosition(overlay.vertices);
      const category = state.categories.find(c => c.id === overlay.categoryId)!;
      await numberBadge(numbers.get(overlay.id)!, point.x, point.y, 8.5, category.color);
    }
    const types = new Map((state.pointTypes ?? DEFAULT_POINT_TYPES).map(type => [type.id, type]));
    for (const point of state.points?.filter(p => p.page === index) ?? []) {
      const type = types.get(point.typeId);
      if (!type) continue;
      const label = pointBadgeText(type, point.quantity);
      await badge(pointBadgeLayout(label, point.position, info), label, type.color);
    }
    const legend = getLegend(state, index, info, title);
    const layout = legendLayout(info, state, index, title);
    if (legend.visible && (layout.groups.length || layout.points.length)) {
      if (layout.height > info.height) throw new Error(`The legend is too tall for page ${index + 1}. Shorten its text, reduce its room entries, or hide the legend on this page.`);
      const { x, y } = legend;
      const s = layout.scale;
      rect(x, y, layout.width, layout.height, '#FFFFFF');
      for (const item of layout.items) {
        if (item.type === 'text') await text(item.text, x + item.x * s, y + item.y * s, item.size * s, item.color, item.weight === 600);
        else if (item.type === 'number') await numberBadge(item.number, x + item.x * s, y + item.y * s, item.radius * s, item.color);
        else if (item.type === 'badge') await badge(badgeBox(item.text, x + item.x * s, y + item.y * s, item.size * s), item.text, item.color);
        else if (item.type === 'rule') rect(x + item.x * s, y + item.y * s, item.width * s, 0.6 * s, '#BBBBBB');
        else rect(x + item.x * s, y + item.y * s, item.width * s, item.height * s, item.category.color, item.category.opacity, item.category.color, 1.4 * s);
      }
    }
    for (const note of state.callouts?.filter(note => note.page === index) ?? []) {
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

import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
// Electron's bundled Chromium can lag the APIs required by the modern build.
// Use PDF.js's supported compatibility build in both renderer and worker.
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { checkPageCount, checkPageSize } from './limits';
import { INITIAL_CATEGORIES, type EditorState, type Matrix, type PageInfo } from './model';

// Loaded on demand by the app, so PDF.js and pdf-lib stay out of the first script.
export { PDFDocument };
export { applyPdfComments, readPdfComments, submitPdfComments } from './pdfComments';

GlobalWorkerOptions.workerSrc = workerUrl;

export async function openDocument(bytes: Uint8Array): Promise<{ document: PDFDocumentProxy; pages: PageInfo[] }> {
  // PDF.js transfers its buffer to the worker. Keep the source bytes intact for export.
  const document = await getDocument({ data: bytes.slice() }).promise;
  try {
    checkPageCount(document.numPages);
    const pages = await Promise.all(Array.from({ length: document.numPages }, async (_, index) => {
      const page = await document.getPage(index + 1);
      const viewport = page.getViewport({ scale: 1 });
      checkPageSize(viewport.width, viewport.height, index);
      return { width: viewport.width, height: viewport.height, transform: viewport.transform as Matrix };
    }));
    return { document, pages };
  } catch (error) { await document.loadingTask.destroy(); throw error; }
}

export function hexRgb(hex: string) {
  return rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);
}
export async function createDemo(): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const width = 1190.55, height = 841.89;
  const page = pdf.addPage([width, height]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = '#56615B';
  const text = (t: string, x: number, y: number, size = 10, strong = false, color = ink) => page.drawText(t, { x, y: height - y, size, font: strong ? bold : regular, color: hexRgb(color) });
  const line = (path: string, thickness = 1, color = ink) => page.drawSvgPath(path, { x: 0, y: height, borderColor: hexRgb(color), borderWidth: thickness });
  const roomLabel = (name: string, id: string, x: number, y: number) => { text(name, x, y, 12, true); text(id, x, y + 18, 8, false, '#7B847E'); };
  text('THE WORKPLACE', 77, 76, 11, true, '#34483C');
  text('Ground floor plan', 77, 111, 25, false, '#34483C');
  text('ILLUSTRATIVE EXAMPLE / NOT FOR CONSTRUCTION', 803, 75, 8, false, '#7B847E');
  text('Try tracing a room, or open your own PDF.', 839, 99, 9);
  line('M 77 136 L 1114 136', 0.7, '#BBC3BD');
  // Architectural wall geometry; coordinates are also used by the sample overlays.
  line('M 90 190 L 900 190 Q 1090 190 1090 365 L 1090 600 L 90 600 Z', 4);
  line('M 90 365 L 210 365 M 255 365 L 500 365 M 545 365 L 790 365 M 835 365 L 1090 365', 3);
  line('M 90 425 L 210 425 M 255 425 L 500 425 M 545 425 L 790 425 M 835 425 L 1090 425', 3);
  line('M 360 190 L 360 365 M 650 190 L 650 365 M 890 190 L 890 365 M 360 425 L 360 600 M 650 425 L 650 600 M 890 425 L 890 600', 2.5);
  line('M 890 510 L 1090 510 M 990 510 L 990 600', 2.5);
  // Door swings.
  for (const x of [210, 500, 790]) {
    line(`M ${x} 365 L ${x} 320 M ${x} 320 Q ${x + 45} 320 ${x + 45} 365`, 0.75, '#88948B');
    line(`M ${x} 425 L ${x} 470 M ${x} 470 Q ${x + 45} 470 ${x + 45} 425`, 0.75, '#88948B');
  }
  // Window lines.
  for (const x of [115, 225, 395, 520, 685, 790]) {
    line(`M ${x} 187 L ${x + 75} 187 M ${x} 193 L ${x + 75} 193`, 1, '#95AAA0');
    line(`M ${x} 597 L ${x + 75} 597 M ${x} 603 L ${x + 75} 603`, 1, '#95AAA0');
  }
  roomLabel('Seminar room', 'G.01 / 36 seats', 164, 278);
  roomLabel('Learning studio', 'G.02 / 24 seats', 443, 278);
  roomLabel('Meeting room', 'G.03 / 12 seats', 719, 278);
  roomLabel('Collaboration', 'G.04 / 8 seats', 939, 301);
  roomLabel('Project room', 'G.05 / 16 seats', 165, 511);
  roomLabel('Staff workspace', 'G.06 / 10 desks', 444, 511);
  roomLabel('AV & support', 'G.07', 720, 511);
  text('STORE', 923, 472, 9, true); text('WC', 927, 561, 9, true); text('WC', 1027, 561, 9, true);
  text('MAIN CIRCULATION', 478, 399, 9, false, '#7B847E');
  // Furniture is deliberately lighter than the room boundary.
  for (const [cx, cy] of [[220, 240], [490, 240], [750, 240], [220, 550], [490, 550]]) {
    line(`M ${cx - 38} ${cy - 14} L ${cx + 38} ${cy - 14} L ${cx + 38} ${cy + 14} L ${cx - 38} ${cy + 14} Z`, 0.6, '#BBC3BD');
  }
  // Dimension annotations.
  line('M 90 160 L 890 160 M 90 155 L 90 165 M 360 155 L 360 165 M 650 155 L 650 165 M 890 155 L 890 165', 0.5, '#A2ADA5');
  text('7 200', 204, 156, 8); text('7 800', 487, 156, 8); text('6 400', 753, 156, 8);
  line('M 63 190 L 63 600 M 58 190 L 68 190 M 58 365 L 68 365 M 58 425 L 68 425 M 58 600 L 68 600', 0.5, '#A2ADA5');
  // Drawing footer and scale reference are source PDF content, not editor chrome.
  line('M 77 664 L 1114 664', 0.7, '#BBC3BD');
  text('DRAWING NOTES', 77, 691, 8, true);
  text('Example geometry for exploring PDF Overlayer.', 77, 711, 9);
  text('No real building or surveyed dimensions are represented.', 77, 727, 9);
  text('N', 560, 697, 9, true); line('M 563 731 L 563 705 L 557 715 M 563 705 L 569 715', 1);
  text('DRAWING', 648, 691, 8, true); text('EX-001', 648, 712, 13, true);
  text('REVISION', 780, 691, 8, true); text('A / EXAMPLE', 780, 712, 10);
  text('PDF OVERLAYER', 77, 801, 8, true); text('Original page size: A3 landscape', 77, 816, 8);
  return pdf.save();
}

export function demoState(): EditorState {
  return {
    categories: structuredClone(INITIAL_CATEGORIES),
    overlays: [
      { id: 'sample-1', page: 0, name: 'Seminar room', categoryId: 'teaching', vertices: [{ x: 92, y: 192 }, { x: 358, y: 192 }, { x: 358, y: 363 }, { x: 92, y: 363 }] },
      { id: 'sample-2', page: 0, name: 'Meeting room', categoryId: 'meeting', vertices: [{ x: 652, y: 192 }, { x: 888, y: 192 }, { x: 888, y: 363 }, { x: 652, y: 363 }] },
      { id: 'sample-3', page: 0, name: 'AV & support', categoryId: 'support', vertices: [{ x: 652, y: 427 }, { x: 888, y: 427 }, { x: 888, y: 598 }, { x: 652, y: 598 }] },
    ], legends: {},
  };
}

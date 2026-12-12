import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFRef, PDFString } from 'pdf-lib';
import { COMMENT_LIMIT, inverseMatrix, transformPoint, type CommentChange, type PageInfo, type Point } from './model';
import { LIMITS, checkPageTree, formatLimit } from './limits';

export interface PdfComment {
  id: string;
  page: number;
  text: string;
  author: string;
  subtype: string;
  point?: Point;
  replyTo?: string;
  editable: boolean;
}

const markup = new Set([
  'Text', 'FreeText', 'Highlight', 'Underline', 'Squiggly', 'StrikeOut', 'Stamp',
  'Caret', 'Ink', 'Square', 'Circle', 'Line', 'Polygon', 'PolyLine', 'FileAttachment',
  'Sound', 'Redact',
]);
const name = PDFName.of;
function readName(dict: PDFDict, key: string) {
  const value = dict.lookup(name(key));
  if (value instanceof PDFName) return value.decodeText();
}
function readText(dict: PDFDict, key: string): string {
  const value = dict.lookup(name(key));
  if (value instanceof PDFString || value instanceof PDFHexString) return value.decodeText();
  return '';
}

function annotationEntries(pdf: PDFDocument) {
  checkPageTree(pdf);
  let total = 0;
  return pdf.getPages().flatMap((page, pageIndex) => {
    const annots = page.node.Annots();
    if (!annots) return [];
    total += annots.size();
    if (total > LIMITS.pdfAnnotations) throw new Error(`This PDF has more than ${formatLimit(LIMITS.pdfAnnotations)} annotations, which is more than PDF Overlayer can open.`);
    return annots.asArray().flatMap((raw, index) => {
      const dict = pdf.context.lookup(raw);
      return dict instanceof PDFDict ? [{ id: `pdf:${pageIndex}:${index}`, page: pageIndex, raw, dict, annots, index }] : [];
    });
  });
}

function readPoint(dict: PDFDict, info: PageInfo): Point | undefined {
  const rect = dict.lookup(name('Rect'));
  if (!(rect instanceof PDFArray) || rect.size() !== 4) return;
  const values = rect.asArray().map(value => dict.context.lookup(value));
  if (!values.every(value => value instanceof PDFNumber)) return;
  const [x1, y1, x2, y2] = values.map(value => value.asNumber());
  return transformPoint({ x: (x1 + x2) / 2, y: (y1 + y2) / 2 }, info.transform);
}

export function readPdfComments(pdf: PDFDocument, pages: PageInfo[]): PdfComment[] {
  const entries = annotationEntries(pdf);
  const ids = new Map(entries.map(entry => [entry.dict, entry.id]));
  let count = 0, characters = 0;
  return entries.flatMap(({ id, page, dict }) => {
    const subtype = readName(dict, 'Subtype');
    if (!subtype || !markup.has(subtype) || dict.has(name('StateModel'))) return [];
    if (++count > LIMITS.pdfComments) throw new Error(`This PDF has more than ${formatLimit(LIMITS.pdfComments)} comments, which is more than PDF Overlayer can open.`);
    const full = readText(dict, 'Contents');
    characters += full.length;
    if (characters > LIMITS.commentText) throw new Error(`The comments in this PDF hold more than ${formatLimit(LIMITS.commentText)} characters of text, which is more than PDF Overlayer can open.`);
    // Show the start of an oversized comment, and keep it read-only so an edit cannot discard the rest.
    const truncated = full.length > COMMENT_LIMIT;
    const text = truncated ? full.slice(0, COMMENT_LIMIT) + '…' : full;
    const parent = dict.lookup(name('IRT'));
    const replyTo = parent instanceof PDFDict && readName(dict, 'RT') !== 'Group' ? ids.get(parent) : undefined;
    const flagValue = dict.lookup(name('F'));
    const flags = flagValue instanceof PDFNumber ? flagValue.asNumber() : 0;
    return [{
      id, page, text, author: readText(dict, 'T').slice(0, 100), subtype, replyTo,
      point: readPoint(dict, pages[page]),
      // A free-text appearance can contain positioned text independent of /Contents.
      editable: !(flags & (64 | 512)) && subtype !== 'FreeText' && !truncated,
    }];
  });
}

export function commentsWithChanges(original: PdfComment[], changes: CommentChange[]): PdfComment[] {
  const edits = new Map(changes.map(change => [change.id, change]));
  return [
    ...original.map(comment => {
      const edit = edits.get(comment.id);
      return edit?.kind === 'edit' ? { ...comment, text: edit.text } : comment;
    }),
    ...changes.flatMap(change => change.kind === 'add' ? [{ ...change, subtype: 'Text', editable: true }] : []),
  ];
}

export function applyPdfComments(pdf: PDFDocument, pages: PageInfo[], changes: CommentChange[] = []) {
  if (!changes.length) return;
  const entries = new Map(annotationEntries(pdf).map(entry => [entry.id, entry]));
  const originals = new Map(readPdfComments(pdf, pages).map(comment => [comment.id, comment]));
  const added = new Map<string, { ref: PDFRef; change: Extract<CommentChange, { kind: 'add' }> }>();
  for (const change of changes) {
    const modified = PDFString.fromDate(new Date(change.date));
    if (change.kind === 'edit') {
      const entry = entries.get(change.id);
      if (!entry || !originals.get(change.id)?.editable) throw new Error('An edited comment no longer matches this PDF.');
      entry.dict.set(name('Contents'), PDFHexString.fromText(change.text));
      entry.dict.set(name('M'), modified);
      entry.dict.delete(name('RC')); // Do not leave a stale rich-text version of the old contents.
      continue;
    }
    const info = pages[change.page];
    if (!info || change.point.x < 0 || change.point.x > info.width || change.point.y < 0 || change.point.y > info.height) {
      throw new Error('A comment is placed outside its PDF page.');
    }
    const page = pdf.getPage(change.page);
    const inverse = inverseMatrix(info.transform);
    const { x, y } = transformPoint(change.point, inverse);
    const radius = 9 * Math.hypot(inverse[0], inverse[1]);
    const annotation = pdf.context.obj({
      Type: 'Annot', Subtype: 'Text', Name: 'Comment', P: page.ref,
      Rect: [x - radius, y - radius, x + radius, y + radius],
      Contents: PDFHexString.fromText(change.text), T: PDFHexString.fromText(change.author),
      NM: PDFHexString.fromText(change.id), CreationDate: modified, M: modified, F: 24, C: [1, 0.81, 0.35],
    });
    const ref = pdf.context.register(annotation);
    page.node.addAnnot(ref);
    added.set(change.id, { ref, change });
  }
  for (const { ref, change } of added.values()) {
    if (!change.replyTo) continue;
    const reply = added.get(change.replyTo);
    const original = entries.get(change.replyTo);
    const parentPage = reply?.change.page ?? originals.get(change.replyTo)?.page;
    if (parentPage !== change.page || change.replyTo === change.id) throw new Error('A reply no longer matches its PDF comment.');
    let target = reply?.ref;
    if (original && !target) {
      target = original.raw instanceof PDFRef ? original.raw : pdf.context.register(original.dict);
      original.annots.set(original.index, target);
    }
    if (!target) throw new Error('A reply no longer matches its PDF comment.');
    const annotation = pdf.context.lookup(ref, PDFDict);
    annotation.set(name('IRT'), target);
    annotation.set(name('RT'), name('R'));
  }
}

export async function submitPdfComments(source: Uint8Array, pages: PageInfo[], changes: CommentChange[]) {
  const pdf = await PDFDocument.load(source, { updateMetadata: false });
  applyPdfComments(pdf, pages, changes);
  return pdf.save();
}

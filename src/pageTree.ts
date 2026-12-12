import { PDFArray, PDFDict, PDFName, PDFRef, type PDFDocument } from 'pdf-lib';
import { checkPageCount } from './limits';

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

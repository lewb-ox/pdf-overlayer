import { PDFArray, PDFDict, PDFHexString, PDFName, PDFOperator, PDFOperatorNames, type PDFDocument, type PDFPage, type PDFRef } from 'pdf-lib';

/**
 * PDF layers (optional content groups), so people viewing the exported plan in Acrobat,
 * Bluebeam or a browser can turn rooms, routes, points, the legend or callouts on and off.
 * Layers are created the first time they are used and added after any the source PDF already has.
 */
export function pdfLayers(pdf: PDFDocument) {
  const context = pdf.context;
  const groups = new Map<string, PDFRef>();
  const pageKeys = new Map<PDFPage, Map<string, PDFName>>();
  let properties: { ocgs: PDFArray; order: PDFArray; on: PDFArray } | undefined;

  const setUp = () => {
    if (properties) return properties;
    let root = pdf.catalog.lookupMaybe(PDFName.of('OCProperties'), PDFDict);
    if (!root) { root = context.obj({}); pdf.catalog.set(PDFName.of('OCProperties'), root); }
    const array = (dict: PDFDict, key: string) => {
      let value = dict.lookupMaybe(PDFName.of(key), PDFArray);
      if (!value) { value = context.obj([]); dict.set(PDFName.of(key), value); }
      return value;
    };
    let config = root.lookupMaybe(PDFName.of('D'), PDFDict);
    if (!config) { config = context.obj({}); root.set(PDFName.of('D'), config); }
    properties = { ocgs: array(root, 'OCGs'), order: array(config, 'Order'), on: array(config, 'ON') };
    return properties;
  };

  const group = (name: string) => {
    let ref = groups.get(name);
    if (!ref) {
      const { ocgs, order, on } = setUp();
      ref = context.register(context.obj({ Type: 'OCG', Name: PDFHexString.fromText(name) }));
      ocgs.push(ref); order.push(ref); on.push(ref);
      groups.set(name, ref);
    }
    return ref;
  };

  /** Runs draw with everything it adds to the page inside the named layer. */
  return async function layer<T>(page: PDFPage, name: string, draw: () => T | Promise<T>): Promise<T> {
    let keys = pageKeys.get(page);
    if (!keys) { keys = new Map(); pageKeys.set(page, keys); }
    let key = keys.get(name);
    if (!key) {
      const { Resources } = page.node.normalizedEntries();
      let dict = Resources.lookupMaybe(PDFName.of('Properties'), PDFDict);
      if (!dict) { dict = context.obj({}); Resources.set(PDFName.of('Properties'), dict); }
      let n = 1;
      while (dict.has(PDFName.of(`PdfOverlayer${n}`))) n++;
      key = PDFName.of(`PdfOverlayer${n}`);
      dict.set(key, group(name));
      keys.set(name, key);
    }
    page.pushOperators(PDFOperator.of(PDFOperatorNames.BeginMarkedContentSequence, [PDFName.of('OC'), key]));
    try { return await draw(); }
    finally { page.pushOperators(PDFOperator.of(PDFOperatorNames.EndMarkedContent)); }
  };
}

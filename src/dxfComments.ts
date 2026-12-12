import { COMMENT_LIMIT } from './model';
import { LIMITS, formatLimit } from './limits';

interface DxfComment {
  start: number;
  end: number;
  text: string;
}
export interface DxfReview {
  bytes: Uint8Array;
  comments: DxfComment[];
  eof: number;
  modern: boolean;
  newline: string;
}

const utf8 = new TextEncoder();
const ascii = new TextDecoder('windows-1252');
const codePages: Record<string, string> = {
  '874': 'windows-874', '932': 'shift_jis', '936': 'gbk', '949': 'euc-kr', '950': 'big5',
};
const unicodeEscape = /\\U\+([0-9a-f]{4})/gi;

export function readDxfComments(bytes: Uint8Array): DxfReview {
  if (ascii.decode(bytes.subarray(0, 18)) === 'AutoCAD Binary DXF') {
    throw new Error('Binary DXF does not support file comments. Save a text DXF copy first.');
  }
  const hasBom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  let offset = hasBom ? 3 : 0;
  let eof = -1;
  let version = 0;
  let codePage = 'windows-1252';
  let headerKey = '';
  const ranges: Omit<DxfComment, 'text'>[] = [];
  let commentBytes = 0;
  const newlineAt = bytes.indexOf(10);
  const newline = bytes[newlineAt - 1] === 13 ? '\r\n' : '\n';
  const readLine = () => {
    const start = offset;
    const next = bytes.indexOf(10, start);
    offset = next < 0 ? bytes.length : next + 1;
    let end = next < 0 ? bytes.length : next;
    if (bytes[end - 1] === 13) end--;
    return { start, end };
  };

  while (offset < bytes.length) {
    const codeLine = readLine();
    const code = ascii.decode(bytes.subarray(codeLine.start, codeLine.end)).trim();
    if (!/^\d{1,4}$/.test(code) || offset >= bytes.length) break;
    const value = readLine();
    const group = Number(code);
    if (group === 999) {
      // Bound the dialog before decoding: every comment becomes an editable list item.
      if (ranges.length >= LIMITS.dxfComments) throw new Error(`This DXF has more than ${formatLimit(LIMITS.dxfComments)} comments, which is more than PDF Overlayer can open.`);
      // Byte lengths are an upper bound on decoded characters, apart from \U+ escapes which only shrink.
      if (value.end - value.start > COMMENT_LIMIT * 4) throw new Error(`A comment in this DXF is longer than ${formatLimit(COMMENT_LIMIT)} characters, which is more than PDF Overlayer can open.`);
      commentBytes += value.end - value.start;
      if (commentBytes > LIMITS.commentText * 4) throw new Error(`The comments in this DXF hold more than ${formatLimit(LIMITS.commentText)} characters of text, which is more than PDF Overlayer can open.`);
      ranges.push(value);
      continue;
    }
    if (group === 0 || group === 9 || headerKey) {
      const text = ascii.decode(bytes.subarray(value.start, value.end)).trim();
      if (group === 0 && text === 'EOF') { eof = codeLine.start; break; }
      if (headerKey === '$ACADVER' && group === 1) version = Number(text.slice(2));
      if (headerKey === '$DWGCODEPAGE' && group === 3) {
        const code = /^ANSI_(\d+)$/.exec(text)?.[1];
        if (code) codePage = codePages[code] ?? ('windows-' + code);
      }
      headerKey = group === 9 ? text : '';
    }
  }
  if (eof < 0) throw new Error('Could not read this text DXF: its group pairs or EOF marker are missing.');
  const modern = hasBom || version >= 1021;
  let decoder: TextDecoder;
  try { decoder = new TextDecoder(modern ? 'utf-8' : codePage); }
  catch { decoder = ascii; }
  let characters = 0;
  const comments = ranges.map(range => {
    const text = decoder.decode(bytes.subarray(range.start, range.end)).replace(unicodeEscape, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
    if (text.length > COMMENT_LIMIT) throw new Error(`A comment in this DXF is longer than ${formatLimit(COMMENT_LIMIT)} characters, which is more than PDF Overlayer can open.`);
    if ((characters += text.length) > LIMITS.commentText) throw new Error(`The comments in this DXF hold more than ${formatLimit(LIMITS.commentText)} characters of text, which is more than PDF Overlayer can open.`);
    return { ...range, text };
  });
  return { bytes, comments, eof, modern, newline };
}

export function submitDxfComments(review: DxfReview, edits: Record<number, string>, additions: string[]): Uint8Array {
  const encode = (text: string) => {
    if (/[\r\n\0]/.test(text)) throw new Error('Each DXF comment must be a single line.');
    // Escape literal DXF Unicode markers and avoid transcoding legacy drawing bytes.
    const escaped = text.replace(/\\(?=U\+[0-9a-f]{4})/gi, '\\U+005C');
    return utf8.encode(review.modern ? escaped : escaped.replace(/[^\x20-\x7e]/g, char => '\\U+' + char.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')));
  };
  const chunks: Uint8Array[] = [];
  let offset = 0;
  for (const [index, comment] of review.comments.entries()) {
    if (edits[index] === undefined || edits[index] === comment.text) continue;
    chunks.push(review.bytes.subarray(offset, comment.start), encode(edits[index]));
    offset = comment.end;
  }
  chunks.push(review.bytes.subarray(offset, review.eof));
  for (const text of additions) {
    chunks.push(utf8.encode('999' + review.newline), encode(text), utf8.encode(review.newline));
  }
  chunks.push(review.bytes.subarray(review.eof));
  const result = new Uint8Array(chunks.reduce((size, chunk) => size + chunk.length, 0));
  offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length; }
  return result;
}

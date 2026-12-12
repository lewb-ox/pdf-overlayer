import type { Point } from './model';

/**
 * Drawing symbols for placed points. Symbols come from a symbol pack file that the user
 * loads; none are built into the app, because symbol standards are usually licensed to
 * the organisation that bought them. A project keeps a copy of the symbols it uses, so
 * it opens the same on any computer.
 *
 * Symbol geometry is in millimetres at printed size, centred on the insertion point,
 * with y pointing down. Paths use absolute M, L, Q, C and Z commands only, so they can
 * be transformed point by point for the plan, the PDF and the DXF.
 */
export type SymbolShape =
  | { kind: 'path'; d: string; fill?: boolean }
  | { kind: 'circle'; cx: number; cy: number; r: number; fill?: boolean }
  | { kind: 'text'; x: number; y: number; size: number; text: string; anchor?: 'start' | 'middle' | 'end' };
export interface SymbolDef {
  id: string;
  name: string;
  /** Short code shown in schedules and on the plan when the symbol cannot be drawn. */
  code: string;
  category: string;
  shapes: SymbolShape[];
  /** Example attribute abbreviations from the standard, such as "C – Ceiling". */
  attributes?: string[];
}
export interface SymbolCategory { id: string; name: string; color: string }
export interface SymbolPack {
  format: 'pdf-overlayer-symbols';
  version: 1;
  id: string;
  name: string;
  /** Licence or copyright note shown when the pack is loaded. */
  notice?: string;
  categories: SymbolCategory[];
  symbols: SymbolDef[];
}

export const SYMBOL_LIMITS = { shapes: 60, pathLength: 4000, text: 12, name: 80, code: 6, symbols: 1000, attributes: 40, attribute: 80, notice: 2000, used: 200 };
/** Printed line weight of symbols, in mm. */
export const SYMBOL_STROKE = 0.35;
export const MM = 72 / 25.4;
/** Printed text height of symbol attributes, in mm. */
export const ATTRIBUTE_SIZE = 2.5;

type Command = { op: 'M' | 'L'; to: Point } | { op: 'Q'; c: Point; to: Point } | { op: 'C'; c1: Point; c2: Point; to: Point } | { op: 'Z' };

/** Parses the restricted path syntax. Returns null for anything else. */
export function parseSymbolPath(d: string): Command[] | null {
  if (typeof d !== 'string' || d.length > SYMBOL_LIMITS.pathLength) return null;
  const tokens = d.match(/[MLQCZmlqcz]|-?\d*\.?\d+(?:e-?\d+)?/g);
  if (!tokens || tokens.join('').length !== d.replace(/[\s,]+/g, '').length) return null;
  const commands: Command[] = [];
  let i = 0;
  const num = () => { const value = Number(tokens[i++]); if (!Number.isFinite(value) || Math.abs(value) > 1000) throw new Error(); return value; };
  const point = () => ({ x: num(), y: num() });
  try {
    let op = '';
    while (i < tokens.length) {
      if (/[A-Za-z]/.test(tokens[i])) op = tokens[i++];
      if (op === 'M' || op === 'L') commands.push({ op, to: point() });
      else if (op === 'Q') commands.push({ op, c: point(), to: point() });
      else if (op === 'C') commands.push({ op, c1: point(), c2: point(), to: point() });
      else if (op === 'Z') commands.push({ op });
      else return null;
      if (op === 'M') op = 'L';
    }
  } catch { return null; }
  return commands.length && commands[0].op === 'M' ? commands : null;
}

/** A circle as four cubic curves. */
function circleCommands(cx: number, cy: number, r: number): Command[] {
  const k = 0.5523 * r;
  return [
    { op: 'M', to: { x: cx + r, y: cy } },
    { op: 'C', c1: { x: cx + r, y: cy + k }, c2: { x: cx + k, y: cy + r }, to: { x: cx, y: cy + r } },
    { op: 'C', c1: { x: cx - k, y: cy + r }, c2: { x: cx - r, y: cy + k }, to: { x: cx - r, y: cy } },
    { op: 'C', c1: { x: cx - r, y: cy - k }, c2: { x: cx - k, y: cy - r }, to: { x: cx, y: cy - r } },
    { op: 'C', c1: { x: cx + k, y: cy - r }, c2: { x: cx + r, y: cy - k }, to: { x: cx + r, y: cy } },
    { op: 'Z' },
  ];
}

export interface Placement { position: Point; rotation?: number; size?: number }
/** Page points per symbol millimetre, for a symbol drawn at the given size. */
export const symbolUnit = (size = 1) => MM * size;

/** A symbol placed on the page: its paths in page coordinates, and its text kept upright. */
export function placeSymbol(symbol: SymbolDef, placement: Placement) {
  const unit = symbolUnit(placement.size);
  const angle = (placement.rotation ?? 0) * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
  const map = (p: Point): Point => ({ x: placement.position.x + (p.x * cos - p.y * sin) * unit, y: placement.position.y + (p.x * sin + p.y * cos) * unit });
  const paths: { commands: Command[]; fill: boolean }[] = [];
  const texts: { x: number; y: number; size: number; text: string; anchor: 'start' | 'middle' | 'end' }[] = [];
  for (const shape of symbol.shapes) {
    if (shape.kind === 'text') {
      // Text stays upright: its anchor moves with the symbol, then the baseline offset is applied unrotated.
      const at = map({ x: shape.x, y: shape.y - shape.size * 0.35 });
      texts.push({ x: at.x, y: at.y + shape.size * 0.35 * unit, size: shape.size * unit, text: shape.text, anchor: shape.anchor ?? 'middle' });
      continue;
    }
    const commands = shape.kind === 'circle' ? circleCommands(shape.cx, shape.cy, shape.r) : parseSymbolPath(shape.d) ?? [];
    paths.push({
      fill: !!shape.fill,
      commands: commands.map(c => c.op === 'Z' ? c : c.op === 'Q' ? { op: 'Q', c: map(c.c), to: map(c.to) }
        : c.op === 'C' ? { op: 'C', c1: map(c.c1), c2: map(c.c2), to: map(c.to) } : { op: c.op, to: map(c.to) }),
    });
  }
  return { paths, texts, stroke: SYMBOL_STROKE * unit, radius: 5 * unit };
}

/** Path data for placed commands, optionally mapped again (for the PDF's coordinate space). */
export function commandsToPath(commands: Command[], map: (p: Point) => Point = p => p) {
  const f = (p: Point) => { const q = map(p); return `${+q.x.toFixed(3)} ${+q.y.toFixed(3)}`; };
  return commands.map(c => c.op === 'Z' ? 'Z' : c.op === 'Q' ? `Q ${f(c.c)} ${f(c.to)}` : c.op === 'C' ? `C ${f(c.c1)} ${f(c.c2)} ${f(c.to)}` : `${c.op} ${f(c.to)}`).join(' ');
}

/** Commands as polylines, with curves split into short straight pieces (for DXF). */
export function commandsToPolylines(commands: Command[], steps = 8): { points: Point[]; closed: boolean }[] {
  const lines: { points: Point[]; closed: boolean }[] = [];
  let current: Point[] = [];
  const finish = (closed: boolean) => { if (current.length > 1) lines.push({ points: current, closed }); current = []; };
  for (const c of commands) {
    const from = current.at(-1);
    if (c.op === 'M') { finish(false); current = [c.to]; }
    else if (c.op === 'L') current.push(c.to);
    else if (c.op === 'Z') finish(true);
    else if (from && c.op === 'Q') for (let n = 1; n <= steps; n++) {
      const t = n / steps, u = 1 - t;
      current.push({ x: u * u * from.x + 2 * u * t * c.c.x + t * t * c.to.x, y: u * u * from.y + 2 * u * t * c.c.y + t * t * c.to.y });
    } else if (from && c.op === 'C') for (let n = 1; n <= steps; n++) {
      const t = n / steps, u = 1 - t;
      current.push({ x: u ** 3 * from.x + 3 * u * u * t * c.c1.x + 3 * u * t * t * c.c2.x + t ** 3 * c.to.x, y: u ** 3 * from.y + 3 * u * u * t * c.c1.y + 3 * u * t * t * c.c2.y + t ** 3 * c.to.y });
    }
  }
  finish(false);
  return lines;
}

/**
 * Attribute text round a symbol, after the usual drafting layout: mounting (M) top right,
 * primary technology (T) middle right, schedule reference (X) bottom right and
 * secondary technology (T2) below. Positions are page coordinates; text is upright.
 */
export interface SymbolAttributes { mount?: string; tech?: string; tech2?: string; ref?: string }
export const ATTRIBUTE_KEYS = ['mount', 'tech', 'tech2', 'ref'] as const;
export function attributeLayout(attributes: SymbolAttributes, placement: Placement) {
  const unit = symbolUnit(placement.size), size = ATTRIBUTE_SIZE * unit;
  const { x, y } = placement.position, right = x + 5.6 * unit;
  const slots: Record<keyof SymbolAttributes, { x: number; y: number; anchor: 'start' | 'middle' }> = {
    mount: { x: right, y: y - 2.2 * unit, anchor: 'start' },
    tech: { x: right, y: y + 0.9 * unit, anchor: 'start' },
    ref: { x: right, y: y + 4 * unit, anchor: 'start' },
    tech2: { x, y: y + 8.2 * unit, anchor: 'middle' },
  };
  return ATTRIBUTE_KEYS.filter(key => attributes[key]?.trim()).map(key => ({ ...slots[key], size, text: attributes[key]!.trim() }));
}

const isText = (value: unknown, max: number) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const finite = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 100;
/** Checks one symbol definition, as found in a pack or a saved project. */
export function validSymbol(s: unknown): s is SymbolDef {
  const symbol = s as SymbolDef;
  if (!symbol || typeof symbol !== 'object' || !isText(symbol.id, 80) || !isText(symbol.name, SYMBOL_LIMITS.name) || !isText(symbol.code, SYMBOL_LIMITS.code) ||
    !isText(symbol.category, 80) || !Array.isArray(symbol.shapes) || !symbol.shapes.length || symbol.shapes.length > SYMBOL_LIMITS.shapes) return false;
  if (symbol.attributes !== undefined && (!Array.isArray(symbol.attributes) || symbol.attributes.length > SYMBOL_LIMITS.attributes || !symbol.attributes.every(a => isText(a, SYMBOL_LIMITS.attribute)))) return false;
  return symbol.shapes.every(shape => {
    if (!shape || typeof shape !== 'object') return false;
    if (shape.kind === 'path') return parseSymbolPath(shape.d) !== null && (shape.fill === undefined || typeof shape.fill === 'boolean');
    if (shape.kind === 'circle') return finite(shape.cx) && finite(shape.cy) && finite(shape.r) && shape.r > 0 && (shape.fill === undefined || typeof shape.fill === 'boolean');
    if (shape.kind === 'text') return finite(shape.x) && finite(shape.y) && finite(shape.size) && shape.size > 0 && isText(shape.text, SYMBOL_LIMITS.text) &&
      (shape.anchor === undefined || ['start', 'middle', 'end'].includes(shape.anchor));
    return false;
  });
}

/** Reads a symbol pack file, or explains why it can't be used. */
export function readSymbolPack(text: string): SymbolPack {
  let pack: SymbolPack;
  try { pack = JSON.parse(text); } catch { throw new Error('This is not a symbol pack. Choose the .symbols.json file you were given.'); }
  const bad = (why: string): never => { throw new Error(`This symbol pack can't be used: ${why}.`); };
  if (!pack || pack.format !== 'pdf-overlayer-symbols') bad('it is not a PDF Overlayer symbol pack');
  if (pack.version !== 1) bad('it was made for a newer version of PDF Overlayer');
  if (!isText(pack.id, 80) || !isText(pack.name, SYMBOL_LIMITS.name)) bad('it has no name');
  if (pack.notice !== undefined && (typeof pack.notice !== 'string' || pack.notice.length > SYMBOL_LIMITS.notice)) bad('its notice is too long');
  if (!Array.isArray(pack.categories) || !pack.categories.length || pack.categories.length > 50 ||
    !pack.categories.every(c => c && isText(c.id, 80) && isText(c.name, SYMBOL_LIMITS.name) && /^#[0-9a-fA-F]{6}$/.test(c.color))) bad('its categories are missing or invalid');
  const categories = new Set(pack.categories.map(c => c.id));
  if (!Array.isArray(pack.symbols) || !pack.symbols.length || pack.symbols.length > SYMBOL_LIMITS.symbols) bad('it has no symbols');
  const ids = new Set<string>();
  for (const symbol of pack.symbols) {
    if (!validSymbol(symbol)) bad(`symbol “${String((symbol as SymbolDef)?.name ?? '?').slice(0, 40)}” is invalid`);
    if (!categories.has(symbol.category)) bad(`symbol “${symbol.name}” has an unknown category`);
    if (ids.has(symbol.id)) bad(`symbol id “${symbol.id}” is used twice`);
    ids.add(symbol.id);
  }
  return pack;
}

/** Key a pack's symbol is saved under in a project, so symbols from different packs never clash. */
export const symbolKey = (pack: Pick<SymbolPack, 'id'>, symbol: Pick<SymbolDef, 'id'>) => `${pack.id}:${symbol.id}`;

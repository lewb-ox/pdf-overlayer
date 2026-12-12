import { LIMITS, formatLimit } from './limits';
import { DEFAULT_POINT_TYPES, POINT_LIMITS, type PlacedPoint, type PointType } from './points';
export type { PlacedPoint, PointType } from './points';
import { validScale, type PageScale } from './measure';
import { DEFAULT_ROUTE_TYPES, ROUTE_LIMITS, type Route, type RouteType } from './routes';
export type { PageScale } from './measure';
export type { Route, RouteType } from './routes';
import { CLOUD_LIMITS, type Cloud } from './clouds';
import { ATTRIBUTE_KEYS, SYMBOL_LIMITS, validSymbol, type SymbolDef } from './symbols';
export type { Cloud } from './clouds';

export interface Point { x: number; y: number }
export interface Vertex extends Point { control?: Point }
export interface Category { id: string; label: string; color: string; opacity: number }
export interface Overlay {
  id: string;
  page: number;
  name: string;
  categoryId: string;
  vertices: Vertex[];
  hidden?: boolean;
  number?: number;
  labelPosition?: Point;
}
/** Sections of a page's legend that can be left out, for example to keep a contractor copy simple. */
export const LEGEND_PARTS = ['rooms', 'points', 'routes', 'notes', 'issue'] as const;
export type LegendPart = typeof LEGEND_PARTS[number];
export interface Legend { visible: boolean; x: number; y: number; title?: string; subtitle?: string; note?: string; footer?: string; hide?: LegendPart[] }
/** Legend text fields that a page can override. Unset page fields use the project's value. */
export const LEGEND_TEXT_FIELDS = ['title', 'subtitle', 'note', 'footer'] as const;
export type LegendTextField = typeof LEGEND_TEXT_FIELDS[number];
export const ISSUE_FIELDS = ['drawingNumber', 'revision', 'status', 'issueDate', 'issuedBy'] as const;
export type IssueField = typeof ISSUE_FIELDS[number];
/** Project-wide legend text and issue details, printed on every page's legend. */
export type ProjectInfo = Partial<Record<LegendTextField | IssueField, string>>;
export const PROJECT_FIELD_LIMITS: Record<LegendTextField | IssueField, number> = {
  title: 300, subtitle: 300, note: 1000, footer: 300,
  drawingNumber: 60, revision: 20, status: 60, issueDate: 10, issuedBy: 100,
};
export const ISSUE_STATUSES = ['For information', 'For comment', 'For pricing', 'For construction'];
export interface Callout {
  id: string;
  page: number;
  target: Point;
  box: Point;
  text: string;
}
export const CALLOUT_TEXT_LIMIT = 500;
export interface EditorState {
  categories: Category[];
  overlays: Overlay[];
  legends: Record<number, Legend>;
  commentChanges?: CommentChange[];
  callouts?: Callout[];
  projectInfo?: ProjectInfo;
  /** Kinds of placed point available in this project. Missing in older projects; defaults apply. */
  pointTypes?: PointType[];
  /** Copies of the symbols this project's point types use, keyed by pack and symbol id. */
  symbols?: Record<string, SymbolDef>;
  points?: PlacedPoint[];
  /** Add the point schedule as extra pages at the end of the exported PDF. */
  scheduleInPdf?: boolean;
  /** Hatch rooms by category so they stay distinct in black and white prints. */
  patterns?: boolean;
  /** Real-world scale for each page that has one, keyed by page index. */
  scales?: Record<number, PageScale>;
  routeTypes?: RouteType[];
  routes?: Route[];
  /** Revision clouds round changed areas. */
  clouds?: Cloud[];
}
export type CommentChange = { id: string; text: string; date: string } & (
  { kind: 'edit' } | { kind: 'add'; page: number; point: Point; author: string; replyTo?: string }
);
export const COMMENT_LIMIT = 20_000;
export type Matrix = [number, number, number, number, number, number];
export interface PageInfo {
  width: number;
  height: number;
  transform: Matrix;
}
export type Tool = 'select' | 'line' | 'curve' | 'rect' | 'cloud' | 'point' | 'route' | 'scale' | 'hand' | 'comment' | 'callout';

export const INITIAL_CATEGORIES: Category[] = [
  { id: 'teaching', label: 'AV1', color: '#399B88', opacity: 0.3 },
  { id: 'meeting', label: 'AV2', color: '#DBA24C', opacity: 0.3 },
  { id: 'support', label: 'AV3', color: '#708EC9', opacity: 0.3 },
  { id: 'circulation', label: 'AV4', color: '#BC7A99', opacity: 0.3 },
];
export const emptyState = (): EditorState => ({
  categories: structuredClone(INITIAL_CATEGORIES), overlays: [], legends: {},
});
/** The point types a project uses: its own list, or the defaults for projects that have none. */
export const pointTypesOf = (state: EditorState) => state.pointTypes ?? DEFAULT_POINT_TYPES;
export const routeTypesOf = (state: EditorState) => state.routeTypes ?? DEFAULT_ROUTE_TYPES;
/** Whether the project uses anything from the symbol library. */
const usesSymbols = (state: EditorState) => (state.symbols && Object.keys(state.symbols).length > 0) ||
  state.points?.some(p => p.rotation !== undefined || p.size !== undefined || p.attributes !== undefined);
/** The file version a project needs: 5 for symbols, 4 for revision clouds, 3 for scales or routes, 2 for points, otherwise 1. */
export const projectVersion = (state: EditorState): 1 | 2 | 3 | 4 | 5 => usesSymbols(state) ? 5 : state.clouds?.length ? 4 :
  state.routes?.length || state.routeTypes || (state.scales && Object.keys(state.scales).length) ? 3 : state.points?.length || state.pointTypes ? 2 : 1;
export const uid = () => crypto.randomUUID();

export function inverseMatrix([a, b, c, d, e, f]: Matrix): Matrix {
  const det = a * d - b * c;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) throw new Error('Invalid PDF page transform.');
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
}
export function transformPoint(p: Point, [a, b, c, d, e, f]: Matrix): Point {
  return { x: a * p.x + c * p.y + e, y: b * p.x + d * p.y + f };
}
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export function curveControl(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2 - (b.y - a.y) * 0.28, y: (a.y + b.y) / 2 + (b.x - a.x) * 0.28 };
}
export function pathData(vertices: Vertex[], closed = true, map: (p: Point) => Point = p => p): string {
  if (!vertices.length) return '';
  const first = map(vertices[0]);
  let result = `M ${first.x} ${first.y}`;
  for (let i = 1; i < vertices.length; i++) {
    const v = vertices[i];
    const p = map(v);
    if (v.control) {
      const control = map(v.control);
      result += ` Q ${control.x} ${control.y} ${p.x} ${p.y}`;
    } else result += ` L ${p.x} ${p.y}`;
  }
  if (closed) {
    if (vertices[0].control) {
      const control = map(vertices[0].control);
      result += ` Q ${control.x} ${control.y} ${first.x} ${first.y}`;
    }
    result += ' Z';
  }
  return result;
}

// A closed polygon may be concave or have curved edges, but needs three distinct vertices.
export function validShape(vertices: Vertex[]): boolean {
  if (vertices.length < 3) return false;
  const unique = new Set(vertices.map(p => `${p.x.toFixed(4)},${p.y.toFixed(4)}`));
  if (unique.size < 3) return false;
  // Curved edges can enclose area even when their endpoints lie on a line.
  if (vertices.some(v => v.control)) return true;
  const a = vertices[0];
  return vertices.slice(1, -1).some((b, i) => {
    const c = vertices[i + 2];
    return Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) > 0.01;
  });
}

export { pageCategories, legendLayout, getLegend, legendText, issueLines, formatIssueDate, wrapLabel, roomNumbers, nextRoomNumber, roomMarkerPosition, defaultLegendTitle } from './legend';

export function moveVertex(vertices: Vertex[], index: number, p: Point): Vertex[] {
  const old = vertices[index];
  const dx = p.x - old.x, dy = p.y - old.y;
  return vertices.map((v, i) => ({ ...v, ...(i === index ? p : {}),
    ...(v.control && (i === index || i === (index + 1) % vertices.length) ?
      { control: { x: v.control.x + dx / 2, y: v.control.y + dy / 2 } } : {}),
  }));
}

export interface ProjectFile {
  format: 'pdf-overlayer';
  /** Version 2 adds placed points; version 3 adds page scales and routes; version 4 adds revision clouds; version 5 adds symbols. Older files still open. */
  version: 1 | 2 | 3 | 4 | 5;
  filename: string;
  pdf: string;
  state: EditorState;
}
/**
 * Size budgets for a project, checked when one is opened and before one is saved,
 * so the app never writes a project it would refuse to open again.
 */
export function checkProjectBudgets(state: EditorState, filename = '', action: 'open' | 'save' = 'open') {
  const tooMany = (what: string, limit: number) => {
    throw new Error(`This project has more than ${formatLimit(limit)} ${what}, which is more than PlanMark AV can ${action}. ${action === 'save' ? 'Remove some before saving.' : 'Split the plan into smaller projects.'}`);
  };
  if (filename.length > LIMITS.filename) throw new Error(`This project’s file name is longer than ${LIMITS.filename} characters. Rename the PDF and try again.`);
  if (state.overlays.length > LIMITS.overlays) tooMany('rooms', LIMITS.overlays);
  let vertices = 0;
  for (const o of state.overlays) if (Array.isArray(o?.vertices) && (vertices += o.vertices.length) > LIMITS.vertices) tooMany('room corners in total', LIMITS.vertices);
  if ((state.callouts?.length ?? 0) > LIMITS.callouts) tooMany('callouts', LIMITS.callouts);
  if (Array.isArray(state.points) && state.points.length > LIMITS.points) tooMany('placed points', LIMITS.points);
  if (Array.isArray(state.routes) && state.routes.length > LIMITS.routes) tooMany('routes', LIMITS.routes);
  if (Array.isArray(state.clouds) && state.clouds.length > LIMITS.clouds) tooMany('revision clouds', LIMITS.clouds);
  const changes = state.commentChanges ?? [];
  if (changes.length > LIMITS.commentChanges) tooMany('comment changes', LIMITS.commentChanges);
  let characters = 0;
  for (const change of changes) if (typeof change?.text === 'string' && (characters += change.text.length) > LIMITS.commentText) tooMany('characters of comment text', LIMITS.commentText);
  if (state.legends && typeof state.legends === 'object' && Object.keys(state.legends).length > LIMITS.pages) tooMany('page legends', LIMITS.pages);
}

export function validateProject(value: unknown): ProjectFile {
  const bad = () => { throw new Error('This is not a valid PlanMark AV project. Open a .planmark.json (or older .overlayer.json) file saved by this app.'); };
  if (!value || typeof value !== 'object') return bad();
  const v = value as ProjectFile;
  if (v.format !== 'pdf-overlayer' || ![1, 2, 3, 4, 5].includes(v.version) || typeof v.filename !== 'string' || typeof v.pdf !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(v.pdf)) return bad();
  if (!v.state || !Array.isArray(v.state.categories) || !v.state.categories.length || v.state.categories.length > 100 || !Array.isArray(v.state.overlays)) return bad();
  if ((v.state.callouts !== undefined && !Array.isArray(v.state.callouts)) || (v.state.commentChanges !== undefined && !Array.isArray(v.state.commentChanges))) return bad();
  // Check the aggregate budgets before validating each item, so a crafted file fails fast.
  checkProjectBudgets(v.state, v.filename);
  const ids = new Set<string>();
  for (const c of v.state.categories) {
    if (!c || typeof c.id !== 'string' || ids.has(c.id) || typeof c.label !== 'string' || !c.label.trim() || c.label.length > 80 || !/^#[0-9a-fA-F]{6}$/.test(c.color) || !Number.isFinite(c.opacity) || c.opacity < 0.05 || c.opacity > 0.85) return bad();
    ids.add(c.id);
  }
  const overlayIds = new Set<string>();
  const roomNumbers = new Set<number>();
  const pointOK = (p: Point) => p && Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.x) <= 1e7 && Math.abs(p.y) <= 1e7;
  if (v.state.callouts !== undefined) {
    if (!Array.isArray(v.state.callouts)) return bad();
    const calloutIds = new Set<string>();
    for (const callout of v.state.callouts) {
      if (!callout || typeof callout.id !== 'string' || !callout.id || calloutIds.has(callout.id) ||
        !Number.isInteger(callout.page) || callout.page < 0 || !pointOK(callout.target) || !pointOK(callout.box) ||
        typeof callout.text !== 'string' || !callout.text.trim() || callout.text.length > CALLOUT_TEXT_LIMIT) return bad();
      calloutIds.add(callout.id);
    }
  }
  if (v.state.commentChanges !== undefined) {
    if (!Array.isArray(v.state.commentChanges)) return bad();
    const commentIds = new Set<string>();
    for (const change of v.state.commentChanges) {
      if (!change || typeof change.id !== 'string' || change.id.length > 80 || commentIds.has(change.id) ||
        typeof change.text !== 'string' || !change.text.trim() || change.text.length > COMMENT_LIMIT ||
        typeof change.date !== 'string' || !Number.isFinite(Date.parse(change.date))) return bad();
      if (change.kind === 'add') {
        if (!change.id.startsWith('new:') || !Number.isInteger(change.page) || change.page < 0 || !pointOK(change.point) ||
          typeof change.author !== 'string' || change.author.length > 100 ||
          (change.replyTo !== undefined && (typeof change.replyTo !== 'string' || change.replyTo.length > 80))) return bad();
      } else if (change.kind !== 'edit' || !/^pdf:\d+:\d+$/.test(change.id)) return bad();
      commentIds.add(change.id);
    }
  }
  for (const o of v.state.overlays) {
    if (!o || typeof o.id !== 'string' || overlayIds.has(o.id) || !Number.isInteger(o.page) || o.page < 0 || typeof o.name !== 'string' || o.name.length > 100 || !ids.has(o.categoryId) || !Array.isArray(o.vertices) || o.vertices.length > 5000 || !o.vertices.every(p => pointOK(p) && (!p.control || pointOK(p.control))) || !validShape(o.vertices) || (o.hidden !== undefined && typeof o.hidden !== 'boolean')) return bad();
    overlayIds.add(o.id);
    if (o.number !== undefined) {
      if (!Number.isInteger(o.number) || o.number < 1 || o.number > 99999 || roomNumbers.has(o.number)) return bad();
      roomNumbers.add(o.number);
    }
    if (o.labelPosition !== undefined && !pointOK(o.labelPosition)) return bad();
  }
  if (!v.state.legends || typeof v.state.legends !== 'object' || Array.isArray(v.state.legends)) return bad();
  if (v.state.symbols !== undefined) {
    const symbols = v.state.symbols;
    if (v.version < 5 || !symbols || typeof symbols !== 'object' || Array.isArray(symbols) || Object.keys(symbols).length > SYMBOL_LIMITS.used ||
      !Object.entries(symbols).every(([key, symbol]) => key.length <= 170 && validSymbol(symbol))) return bad();
  }
  if (v.state.pointTypes !== undefined || v.state.points !== undefined) {
    if (v.version < 2) return bad();
    const types = v.state.pointTypes ?? DEFAULT_POINT_TYPES;
    if (!Array.isArray(types) || !types.length || types.length > POINT_LIMITS.types) return bad();
    const typeIds = new Set<string>();
    for (const t of types) {
      if (!t || typeof t.id !== 'string' || !t.id || t.id.length > 80 || typeIds.has(t.id) ||
        typeof t.code !== 'string' || !t.code.trim() || t.code.length > POINT_LIMITS.code ||
        typeof t.label !== 'string' || !t.label.trim() || t.label.length > POINT_LIMITS.label || !/^#[0-9a-fA-F]{6}$/.test(t.color) ||
        (t.symbolId !== undefined && (v.version < 5 || typeof t.symbolId !== 'string' || !Object.hasOwn(v.state.symbols ?? {}, t.symbolId)))) return bad();
      typeIds.add(t.id);
    }
    const attributeOK = (a: unknown) => !!a && typeof a === 'object' && !Array.isArray(a) && Object.entries(a).every(([key, value]) =>
      (ATTRIBUTE_KEYS as readonly string[]).includes(key) && (value === undefined || (typeof value === 'string' && value.length <= POINT_LIMITS.attribute)));
    if (v.state.points !== undefined) {
      if (!Array.isArray(v.state.points)) return bad();
      const pointIds = new Set<string>();
      for (const p of v.state.points) {
        if (!p || typeof p.id !== 'string' || !p.id || p.id.length > 80 || pointIds.has(p.id) || !Number.isInteger(p.page) || p.page < 0 ||
          !typeIds.has(p.typeId) || !pointOK(p.position) || !Number.isInteger(p.quantity) || p.quantity < 1 || p.quantity > POINT_LIMITS.quantity ||
          (p.mountingHeight !== undefined && (typeof p.mountingHeight !== 'string' || p.mountingHeight.length > POINT_LIMITS.mountingHeight)) ||
          (p.notes !== undefined && (typeof p.notes !== 'string' || p.notes.length > POINT_LIMITS.notes)) ||
          ((p.rotation !== undefined || p.size !== undefined || p.attributes !== undefined) && v.version < 5) ||
          (p.rotation !== undefined && (typeof p.rotation !== 'number' || !Number.isFinite(p.rotation) || Math.abs(p.rotation) > 360)) ||
          (p.size !== undefined && (typeof p.size !== 'number' || !(p.size >= POINT_LIMITS.minSize && p.size <= POINT_LIMITS.maxSize))) ||
          (p.attributes !== undefined && !attributeOK(p.attributes))) return bad();
        pointIds.add(p.id);
      }
    }
  }
  if (v.state.scales !== undefined || v.state.routeTypes !== undefined || v.state.routes !== undefined) {
    if (v.version < 3) return bad();
    if (v.state.scales !== undefined) {
      if (!v.state.scales || typeof v.state.scales !== 'object' || Array.isArray(v.state.scales)) return bad();
      for (const [page, scale] of Object.entries(v.state.scales)) if (!/^\d+$/.test(page) || !validScale(scale)) return bad();
    }
    const types = v.state.routeTypes ?? DEFAULT_ROUTE_TYPES;
    if (!Array.isArray(types) || !types.length || types.length > ROUTE_LIMITS.types) return bad();
    const routeTypeIds = new Set<string>();
    for (const t of types) {
      if (!t || typeof t.id !== 'string' || !t.id || t.id.length > 80 || routeTypeIds.has(t.id) || typeof t.label !== 'string' || !t.label.trim() ||
        t.label.length > ROUTE_LIMITS.label || !/^#[0-9a-fA-F]{6}$/.test(t.color) || !Array.isArray(t.dash) || t.dash.length > 8 ||
        !t.dash.every(n => Number.isFinite(n) && n > 0 && n <= 100)) return bad();
      routeTypeIds.add(t.id);
    }
    if (v.state.routes !== undefined) {
      if (!Array.isArray(v.state.routes)) return bad();
      const routeIds = new Set<string>();
      for (const r of v.state.routes) {
        if (!r || typeof r.id !== 'string' || !r.id || r.id.length > 80 || routeIds.has(r.id) || !Number.isInteger(r.page) || r.page < 0 ||
          !routeTypeIds.has(r.typeId) || !Array.isArray(r.vertices) || r.vertices.length < 2 || r.vertices.length > ROUTE_LIMITS.vertices ||
          !r.vertices.every(pointOK) || (r.notes !== undefined && (typeof r.notes !== 'string' || r.notes.length > ROUTE_LIMITS.notes))) return bad();
        routeIds.add(r.id);
      }
    }
  }
  if (v.state.scheduleInPdf !== undefined && typeof v.state.scheduleInPdf !== 'boolean') return bad();
  if (v.state.patterns !== undefined && typeof v.state.patterns !== 'boolean') return bad();
  if (v.state.clouds !== undefined) {
    if (v.version < 4 || !Array.isArray(v.state.clouds)) return bad();
    const cloudIds = new Set<string>();
    const size = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= CLOUD_LIMITS.minSize && n <= 1e6;
    for (const c of v.state.clouds) {
      if (!c || typeof c.id !== 'string' || !c.id || c.id.length > 80 || cloudIds.has(c.id) || !Number.isInteger(c.page) || c.page < 0 ||
        !pointOK({ x: c.x, y: c.y }) || !size(c.width) || !size(c.height) ||
        (c.revision !== undefined && (typeof c.revision !== 'string' || c.revision.length > CLOUD_LIMITS.revision))) return bad();
      cloudIds.add(c.id);
    }
  }
  if (v.state.projectInfo !== undefined) {
    const info = v.state.projectInfo;
    if (!info || typeof info !== 'object' || Array.isArray(info)) return bad();
    for (const [key, value] of Object.entries(info)) {
      const limit = Object.hasOwn(PROJECT_FIELD_LIMITS, key) ? PROJECT_FIELD_LIMITS[key as keyof typeof PROJECT_FIELD_LIMITS] : 0;
      if (!limit || (value !== undefined && (typeof value !== 'string' || value.length > limit))) return bad();
    }
    if (info.issueDate && !/^\d{4}-\d{2}-\d{2}$/.test(info.issueDate)) return bad();
  }
  for (const [page, l] of Object.entries(v.state.legends)) {
    if (!/^\d+$/.test(page) || !l || typeof l.visible !== 'boolean' || !pointOK(l)) return bad();
    for (const key of ['title', 'subtitle', 'note', 'footer'] as const) if (l[key] !== undefined && (typeof l[key] !== 'string' || l[key].length > (key === 'note' ? 1000 : 300))) return bad();
    if (l.hide !== undefined && (!Array.isArray(l.hide) || l.hide.length > LEGEND_PARTS.length || new Set(l.hide).size !== l.hide.length || !l.hide.every(part => (LEGEND_PARTS as readonly string[]).includes(part)))) return bad();
  }
  return v;
}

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

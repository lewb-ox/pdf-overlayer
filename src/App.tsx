import { Suspense, lazy, useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { BookOpen, Cloud as CloudIcon, Shapes, ArrowDownToLine, ArrowLeft, Copy, ListChecks, MapPin, Route as RouteIcon, Ruler, Square, ArrowRight, Check, ChevronDown, CircleHelp, DraftingCompass, Eye, EyeOff, FileText, FolderOpen, Hand, Layers2, LoaderCircle, Maximize, Menu, MessageSquare, MessageSquarePlus, Minus, MousePointer2, PanelLeftClose, Pencil, Plus, Redo2, Save, ShieldCheck, Spline, Trash2, Undo2, Upload, VectorSquare, X } from 'lucide-react';
import { PlanCanvas } from './PlanCanvas';
import { MAX_ZOOM, MIN_ZOOM } from './zoom';
import { offsetVertices, rectangleCorners } from './snap';
import { POINT_LIMITS, pointCounts, type PlacedPoint, type PointType } from './points';
import { formatArea, formatLength, parseDistance, polylineLength, scaleFromPoints, scaleFromRatio } from './measure';
import { ROUTE_LIMITS, type RouteType } from './routes';
import { flatten, polygonArea } from './schedule';
import { CalloutEditor } from './CalloutEditor';
import { ThemeControl } from './ThemeControl';
import { LegendFields, LegendParts, ProjectFields } from './LegendFields';
import { CommentsPanel, type CommentDraft } from './CommentsPanel';
import { historyReducer } from './history';
import type { DxfReview } from './dxfComments';
import { autosave, clearAutosave, readAutosave } from './autosave';
import { base64ToBytes, bytesToBase64, download } from './files';
import { CLOUD_COLOR, CLOUD_LIMITS, cloudFromCorners, type Cloud } from './clouds';
import { ATTRIBUTE_KEYS, SYMBOL_LIMITS, symbolKey, type SymbolAttributes, type SymbolDef, type SymbolPack } from './symbols';
import { SymbolGraphic } from './LegendGraphic';
import { TypeEditor } from './TypeEditor';
import { checkProjectBudgets, commentsWithChanges, pointTypesOf, routeTypesOf, projectVersion, type PageScale, type Route, defaultLegendTitle, LEGEND_TEXT_FIELDS, legendText, type LegendTextField, emptyState, getLegend, nextRoomNumber, roomNumbers, uid, validShape, validateProject, type Callout, type Category, type CommentChange, type EditorState, type Overlay, type PageInfo, type Point, type PdfComment, type ProjectFile, type Tool, type Vertex } from './model';

// PDF.js and pdf-lib are most of the app's code. Load them in their own chunks so the
// editor shell paints first; the export, DXF and DWG code loads when first used.
const loadPdf = () => import('./pdf');
const DxfCommentsDialog = lazy(() => import('./DxfCommentsDialog').then(m => ({ default: m.DxfCommentsDialog })));
const SymbolLibraryDialog = lazy(() => import('./SymbolLibraryDialog').then(m => ({ default: m.SymbolLibraryDialog })));
const ScheduleDialog = lazy(() => import('./ScheduleDialog').then(m => ({ default: m.ScheduleDialog })));
const DwgExportDialog = lazy(() => import('./DwgExportDialog').then(m => ({ default: m.DwgExportDialog })));

function IconButton({ label, children, className = '', ...rest }: { label: string; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={`icon-button ${className}`} title={label} aria-label={label} {...rest}>{children}</button>;
}
const TOOLS: { id: Tool; label: string; key: string; icon: ReactNode }[] = [
  { id: 'select', label: 'Select', key: 'V', icon: <MousePointer2 size={17}/> },
  { id: 'line', label: 'Straight edge', key: 'S', icon: <VectorSquare size={17}/> },
  { id: 'curve', label: 'Curved edge', key: 'C', icon: <Spline size={18}/> },
  { id: 'rect', label: 'Rectangle', key: 'B', icon: <Square size={16}/> },
  { id: 'point', label: 'Point', key: 'P', icon: <MapPin size={17}/> },
  { id: 'route', label: 'Route', key: 'R', icon: <RouteIcon size={17}/> },
  { id: 'callout', label: 'Callout', key: 'T', icon: <MessageSquarePlus size={17}/> },
  { id: 'cloud', label: 'Revision cloud', key: 'K', icon: <CloudIcon size={17}/> },
  { id: 'hand', label: 'Pan', key: 'H', icon: <Hand size={17}/> },
];
type SelectionKind = 'room' | 'callout' | 'point' | 'route' | 'cloud';
type Selection = { kind: SelectionKind; id: string } | null;
const planChanged = (a: EditorState, b: EditorState) => a.categories !== b.categories || a.overlays !== b.overlays || a.legends !== b.legends || a.callouts !== b.callouts || a.projectInfo !== b.projectInfo || a.points !== b.points || a.pointTypes !== b.pointTypes || a.scheduleInPdf !== b.scheduleInPdf || a.patterns !== b.patterns || a.scales !== b.scales || a.routes !== b.routes || a.routeTypes !== b.routeTypes || a.clouds !== b.clouds;

export function App() {
  const [history, dispatch] = useReducer(historyReducer, { past: [], present: emptyState(), future: [] });
  const state = history.present;
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [source, setSource] = useState<Uint8Array | null>(null);
  const [pages, setPages] = useState<PageInfo[]>([]);
  const [filename, setFilename] = useState('');
  const [page, setPage] = useState(0);
  const [isDemo, setIsDemo] = useState(true);
  const [busy, setBusy] = useState<string | null>('Preparing example plan');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // The notice text that offers Undo, so a delete is never silent.
  const [undoNotice, setUndoNotice] = useState<string | null>(null);
  const deletedNotice = (what: string) => { const text = `${what} deleted.`; setNotice(text); setUndoNotice(text); };
  const [tool, setTool] = useState<Tool>('select');
  const [activeCategory, setActiveCategory] = useState('teaching');
  // One selection for everything on the plan, so a room, callout and point can never be selected at once.
  const [selection, setSelection] = useState<Selection>(null);
  const selected = selection?.kind === 'room' ? selection.id : null;
  const selectedCallout = selection?.kind === 'callout' ? selection.id : null;
  const selectedPoint = selection?.kind === 'point' ? selection.id : null;
  // Setting an id selects that item; setting null clears the selection only if it is of that kind.
  const selectKind = useCallback((kind: SelectionKind) => (id: string | null) =>
    setSelection(current => id ? { kind, id } : current?.kind === kind ? null : current), []);
  const setSelected = useMemo(() => selectKind('room'), [selectKind]);
  const setSelectedCallout = useMemo(() => selectKind('callout'), [selectKind]);
  const setSelectedPoint = useMemo(() => selectKind('point'), [selectKind]);
  const selectedRoute = selection?.kind === 'route' ? selection.id : null;
  const setSelectedRoute = useMemo(() => selectKind('route'), [selectKind]);
  const selectedCloud = selection?.kind === 'cloud' ? selection.id : null;
  const setSelectedCloud = useMemo(() => selectKind('cloud'), [selectKind]);
  const [calloutTarget, setCalloutTarget] = useState<Point | null>(null);
  const [calloutDraft, setCalloutDraft] = useState<Callout | null>(null);
  const [draft, setDraft] = useState<Vertex[]>([]);
  const [pending, setPending] = useState<Point | null>(null);
  const [closingCurve, setClosingCurve] = useState(false);
  const [zoom, setZoom] = useState<number | null>(null);
  const [actualScale, setActualScale] = useState(1);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [projectOpen, setProjectOpen] = useState(false);
  // Whether the legend on this page covers the drawing, and the legend place the user chose to keep anyway.
  const [legendOverlap, setLegendOverlap] = useState(false);
  const [overlapDismissed, setOverlapDismissed] = useState<string | null>(null);
  const [dwgOpen, setDwgOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [symbolsOpen, setSymbolsOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [originalComments, setOriginalComments] = useState<PdfComment[]>([]);
  const [savedCommentChanges, setSavedCommentChanges] = useState<EditorState['commentChanges']>();
  const [selectedComment, setSelectedComment] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState<CommentDraft | null>(null);
  const [commentAuthor, setCommentAuthor] = useState('');
  const [dxf, setDxf] = useState<{ filename: string; review: DxfReview } | null>(null);
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  const [categoryLabel, setCategoryLabel] = useState('');
  const [dirty, setDirty] = useState(false);
  const [dropping, setDropping] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const commentsToggleRef = useRef<HTMLButtonElement>(null);
  const calloutToolRef = useRef<HTMLButtonElement>(null);
  const loadToken = useRef(0);
  const documentRef = useRef<PDFDocumentProxy | null>(null);
  const draftCategory = useRef(activeCategory);
  const category = state.categories.find(c => c.id === activeCategory) ?? state.categories[0];
  const currentOverlays = state.overlays.filter(o => o.page === page);
  const chosen = state.overlays.find(o => o.id === selected);
  const chosenCallout = state.callouts?.find(note => note.id === selectedCallout && note.page === page);
  const pointTypes = pointTypesOf(state);
  const [activePointType, setActivePointType] = useState(pointTypes[0].id);
  const pointType = pointTypes.find(type => type.id === activePointType) ?? pointTypes[0];
  const chosenPoint = state.points?.find(point => point.id === selectedPoint && point.page === page);
  const routeTypes = routeTypesOf(state);
  const [activeRouteType, setActiveRouteType] = useState(routeTypes[0].id);
  const routeType = routeTypes.find(type => type.id === activeRouteType) ?? routeTypes[0];
  const chosenRoute = state.routes?.find(route => route.id === selectedRoute && route.page === page);
  const chosenCloud = state.clouds?.find(cloud => cloud.id === selectedCloud && cloud.page === page);
  const pageScale = state.scales?.[page];
  // The real distance being typed after the second calibration click, or null when not asking.
  const [scaleEntry, setScaleEntry] = useState<string | null>(null);
  // The point or route type being added (no id) or edited in the Inspector.
  const [typeForm, setTypeForm] = useState<{ kind: 'point' | 'route'; id?: string } | null>(null);
  const info = pages[page];
  const loading = busy !== null;
  const legendTitle = defaultLegendTitle(filename);
  const numbers = roomNumbers(state.overlays);
  const comments = useMemo(() => commentsWithChanges(originalComments, state.commentChanges ?? []), [originalComments, state.commentChanges]);
  const unsaved = dirty || savedCommentChanges !== state.commentChanges;
  // Autosave: `session` names the open plan; its PDF is stored the first time it has changes to keep.
  const session = useRef<string | null>(null);
  const storedPdf = useRef<string | null>(null);
  const autosaveWarned = useRef(false);
  const [restoreOffer, setRestoreOffer] = useState<{ filename: string; savedAt: string } | null>(null);

  const commit = useCallback((value: EditorState) => {
    dispatch({ type: 'commit', state: value });
    if (planChanged(state, value)) setDirty(true);
  }, [state]);
  // Colour and opacity inputs update live while dragging, then record one undo step when the drag ends.
  const preview = (value: EditorState) => {
    dispatch({ type: 'preview', state: value });
    if (planChanged(state, value)) setDirty(true);
  };
  const settleEdit = useCallback(() => dispatch({ type: 'settle' }), []);
  const settleOnChange = useCallback((input: HTMLInputElement | null) => {
    if (!input) return;
    input.addEventListener('change', settleEdit);
    return () => input.removeEventListener('change', settleEdit);
  }, [settleEdit]);
  const cancelDraft = () => { setDraft([]); setPending(null); setClosingCurve(false); setScaleEntry(null); };
  const switchTool = (next: Tool) => {
    if (commentDraft || calloutDraft || (next === 'callout' && !info)) return;
    if (draft.length && !((tool === 'line' || tool === 'curve') && (next === 'line' || next === 'curve'))) { setNotice('Finish or cancel the current shape before changing tools.'); return; }
    if (pending) { setNotice('Place the curve bend, or press Backspace to undo the curve endpoint.'); return; }
    if (next !== tool) setCalloutTarget(null);
    if (next === 'callout') { setCommentsOpen(false); setSidebarOpen(false); }
    setTool(next); setSelection(null);
  };
  const loadSource = useCallback(async (bytes: Uint8Array, name: string, nextState?: EditorState, demo = false) => {
    const token = ++loadToken.current;
    setBusy('Opening plan'); setError(null);
    let opened: Awaited<ReturnType<Awaited<ReturnType<typeof loadPdf>>['openDocument']>> | undefined;
    try {
      const { PDFDocument, applyPdfComments, openDocument, readPdfComments } = await loadPdf();
      if (token !== loadToken.current) return;
      // Reject encrypted documents up front rather than failing only at export.
      const parsed = await PDFDocument.load(bytes, { updateMetadata: false });
      opened = await openDocument(bytes);
      if (token !== loadToken.current) return;
      if (nextState && (nextState.overlays.some(o => o.page >= opened!.pages.length) || nextState.callouts?.some(note => note.page >= opened!.pages.length) || nextState.points?.some(point => point.page >= opened!.pages.length) || nextState.routes?.some(route => route.page >= opened!.pages.length) || nextState.clouds?.some(cloud => cloud.page >= opened!.pages.length) || Object.keys(nextState.scales ?? {}).some(key => Number(key) >= opened!.pages.length) || Object.keys(nextState.legends).some(key => Number(key) >= opened!.pages.length))) {
        throw new Error('The saved project references a page that is missing from its PDF.');
      }
      const importedComments = readPdfComments(parsed, opened.pages);
      applyPdfComments(parsed, opened.pages, nextState?.commentChanges);
      const previous = documentRef.current;
      documentRef.current = opened.document;
      setPdf(opened.document); setPages(opened.pages); setSource(bytes); setFilename(name);
      const initial = nextState ?? emptyState();
      const numbers = roomNumbers(initial.overlays);
      initial.overlays = initial.overlays.map(o => ({ ...o, number: numbers.get(o.id) }));
      dispatch({ type: 'reset', state: initial });
      setActiveCategory(initial.categories[0].id); setSelection(null); setPage(0); setZoom(null);
      setDraft([]); setPending(null); setClosingCurve(false); setIsDemo(demo); setDirty(false); setTool('select');
      setEditingCategory(null); setSidebarOpen(false);
      setOriginalComments(importedComments); setSavedCommentChanges(initial.commentChanges);
      setCommentsOpen(false); setSelectedComment(null); setCommentDraft(null);
      setSelectedCallout(null); setCalloutTarget(null); setCalloutDraft(null);
      session.current = demo ? null : uid();
      if (!demo) setRestoreOffer(null);
      void previous?.loadingTask.destroy();
    } catch (e) {
      if (token !== loadToken.current) return;
      const message = e instanceof Error ? e.message : 'Unknown PDF error.';
      setError(/encrypt|password/i.test(message) ? 'Password-protected PDFs are not supported. Save an unprotected copy and open it here.' : `Could not open this file. ${message}`);
    } finally {
      if (opened && documentRef.current !== opened.document) void opened.document.loadingTask.destroy();
      if (token === loadToken.current) setBusy(null);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    readAutosave().then(saved => {
      if (alive && saved && loadToken.current <= 1) setRestoreOffer({ filename: saved.filename, savedAt: saved.savedAt });
    }).catch(() => undefined);
    loadPdf().then(({ createDemo, demoState }) => createDemo().then(bytes => { if (alive && loadToken.current === 0) void loadSource(bytes, 'Example · Ground floor.pdf', demoState(), true); })).catch(() => { if (alive) { setBusy(null); setError('The example could not be loaded. You can still open your own PDF.'); } });
    return () => { alive = false; ++loadToken.current; void documentRef.current?.loadingTask.destroy(); };
  }, [loadSource]);
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => { if (unsaved || draft.length || commentDraft || calloutDraft) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', handler); return () => window.removeEventListener('beforeunload', handler);
  }, [unsaved, draft.length, commentDraft, calloutDraft]);
  useEffect(() => {
    const id = session.current;
    if (!id || !source || isDemo || !unsaved) return;
    const timer = setTimeout(() => {
      const write = async () => {
        await autosave({ id, state, savedAt: new Date().toISOString() }, storedPdf.current === id ? undefined : { id, filename, bytes: source });
        storedPdf.current = id;
      };
      write().catch(() => {
        if (autosaveWarned.current) return;
        autosaveWarned.current = true;
        setNotice('Autosave is not available in this browser. Save an editable project to keep your work.');
      });
    }, 1200);
    return () => clearTimeout(timer);
  }, [state, source, filename, isDemo, unsaved]);
  const restoreAutosave = async () => {
    if (loading) return;
    setBusy('Restoring your work'); setError(null);
    try {
      const saved = await readAutosave();
      if (!saved) throw new Error('The autosaved work could not be found. It may have been cleared by the browser.');
      const project = validateProject({ format: 'pdf-overlayer', version: 5, filename: saved.filename, pdf: '', state: saved.state });
      await loadSource(saved.bytes, project.filename, project.state);
      // Restored work has not been saved to a file yet.
      setDirty(true);
      setNotice('Your work has been restored. Save an editable project to keep a copy.');
    } catch (e) {
      setRestoreOffer(null);
      setError(e instanceof Error ? e.message : 'Could not restore your work.');
    } finally { setBusy(null); }
  };
  const discardAutosave = () => {
    if (!window.confirm('Discard the work kept in this browser? This cannot be undone.')) return;
    setRestoreOffer(null);
    void clearAutosave().catch(() => undefined);
  };
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(null), 6000); return () => clearTimeout(timer); }, [notice]);
  useEffect(() => { if (selected && !state.overlays.some(o => o.id === selected)) setSelected(null); }, [state, selected]);
  // Selecting something on the plan shows its details, so leave the Comments tab when nothing is being written there.
  useEffect(() => { if (selection && commentsOpen && !commentDraft) setCommentsOpen(false); }, [selection]);
  useEffect(() => { if (!state.categories.some(c => c.id === activeCategory)) setActiveCategory(state.categories[0].id); }, [state.categories, activeCategory]);

  const openFile = async (file?: File) => {
    if (!file || loading || dxf) return;
    if (/\.dwg$/i.test(file.name)) { setError('DWG review comments aren’t supported here. Export the drawing as a PDF to review it.'); return; }
    const maxMB = /\.json$/i.test(file.name) ? 160 : 100;
    if (file.size > maxMB * 1024 * 1024) { setError(`This file is larger than ${maxMB} MB. Open a smaller file.`); return; }
    if (!/\.(pdf|json|dxf)$/i.test(file.name)) { setError('Open a PDF, a saved .planmark.json project, or a text DXF.'); return; }
    const openingDxf = /\.dxf$/i.test(file.name);
    if (!openingDxf && (unsaved || draft.length || commentDraft || calloutDraft) && !window.confirm('Open another file? Unsaved changes and drafts will be lost. Choose Cancel to save your project first.')) return;
    setBusy('Reading file'); setError(null);
    try {
      if (openingDxf) {
        const { readDxfComments } = await import('./dxfComments');
        setDxf({ filename: file.name, review: readDxfComments(new Uint8Array(await file.arrayBuffer())) });
      } else if (/\.json$/i.test(file.name)) {
        const project = validateProject(JSON.parse(await file.text()));
        await loadSource(base64ToBytes(project.pdf), project.filename, project.state);
      } else await loadSource(new Uint8Array(await file.arrayBuffer()), file.name);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not read this file.'); }
    finally { setBusy(null); }
  };

  const finishRoute = () => {
    if (draft.length < 2) { setNotice('Click at least two points to draw a route.'); return; }
    const route: Route = { id: uid(), page, typeId: routeType.id, vertices: draft.map(({ x, y }) => ({ x, y })) };
    commit({ ...state, routeTypes, routes: [...(state.routes ?? []), route] });
    cancelDraft(); setSelectedRoute(route.id); setTool('select');
    setNotice(pageScale ? `Route added: ${formatLength(polylineLength(route.vertices) * pageScale.metresPerPoint)}.` : 'Route added. Set the page scale to see its length.');
  };
  const applyScale = (value: PageScale | null) => {
    commit({ ...state, scales: value ? { ...state.scales, [page]: value } : Object.fromEntries(Object.entries(state.scales ?? {}).filter(([key]) => Number(key) !== page)) });
  };
  const confirmScale = () => {
    const metres = parseDistance(scaleEntry ?? '');
    const value = metres && draft.length === 2 ? scaleFromPoints(draft[0], draft[1], metres) : null;
    if (!value) { setNotice('Type the real distance between the two points, for example 5 m or 4800 mm.'); return; }
    applyScale(value); setScaleEntry(null); cancelDraft(); setTool('select');
    setNotice(`Scale set for page ${page + 1}: ${value.source}.`);
  };
  const finishShape = (vertices = draft) => {
    if (tool === 'route') { finishRoute(); return; }
    if (tool === 'scale') return;
    if (tool === 'cloud') { setNotice('Click the opposite corner to finish the revision cloud.'); return; }
    if (pending) { setNotice('Click to place the curve bend first, or press Backspace to remove its endpoint.'); return; }
    if (!validShape(vertices)) { setNotice(tool === 'rect' ? 'Click the opposite corner to finish the rectangle.' : 'Add at least three distinct, non-collinear points to close a room.'); return; }
    const id = uid();
    const number = nextRoomNumber(state.overlays);
    const overlay: Overlay = { id, page, number, name: `Room ${number}`, categoryId: draftCategory.current, vertices };
    commit({ ...state, overlays: [...state.overlays, overlay] });
    cancelDraft(); setSelected(id); setTool('select'); setNotice('Room closed. Drag its points to refine the shape.');
  };
  const addPoint = (point: Point, close: boolean) => {
    if (loading) return;
    if (pending) {
      if (closingCurve) {
        const vertices = draft.map((v, i) => i === 0 ? { ...v, control: point } : v);
        if (validShape(vertices)) {
          const id = uid();
          const number = nextRoomNumber(state.overlays);
          commit({ ...state, overlays: [...state.overlays, { id, page, number, name: `Room ${number}`, categoryId: draftCategory.current, vertices }] });
          cancelDraft(); setSelected(id); setTool('select'); setNotice('Curved room closed. Drag its handles to refine it.');
        }
      } else { setDraft([...draft, { ...pending, control: point }]); setPending(null); }
      return;
    }
    if (tool === 'scale') {
      if (scaleEntry) return;
      if (!draft.length) setDraft([point]);
      else if (Math.hypot(point.x - draft[0].x, point.y - draft[0].y) * actualScale >= 3) { setDraft([draft[0], point]); setScaleEntry(''); }
      return;
    }
    if (tool === 'route') {
      if (!draft.length) setDraft([point]);
      else if (Math.hypot(point.x - draft.at(-1)!.x, point.y - draft.at(-1)!.y) * actualScale >= 3) setDraft([...draft, point]);
      else if (draft.length >= 2) finishRoute();
      return;
    }
    if (tool === 'cloud') {
      if (!draft.length) { setDraft([point]); return; }
      const area = cloudFromCorners(draft[0], point);
      if (Math.min(area.width, area.height) < CLOUD_LIMITS.minSize || Math.min(area.width, area.height) * actualScale < 3) { setNotice('Click the opposite corner of the cloud, away from the first corner.'); return; }
      const id = uid();
      commit({ ...state, clouds: [...state.clouds ?? [], { id, page, ...area, revision: state.projectInfo?.revision?.trim().slice(0, CLOUD_LIMITS.revision) || undefined }] });
      cancelDraft(); setSelectedCloud(id); setTool('select'); setNotice('Revision cloud added. Its tag shows the revision; change it below the plan.');
      return;
    }
    if (!draft.length) { draftCategory.current = category.id; setDraft([point]); return; }
    if (tool === 'rect') {
      const corner = draft[0];
      if (Math.min(Math.abs(point.x - corner.x), Math.abs(point.y - corner.y)) * actualScale < 3) { setNotice('Click the opposite corner of the room, away from the first corner.'); return; }
      finishShape(rectangleCorners(corner, point));
      return;
    }
    if (close) {
      if (tool === 'curve') { setPending(draft[0]); setClosingCurve(true); }
      else finishShape();
      return;
    }
    if (Math.hypot(point.x - draft.at(-1)!.x, point.y - draft.at(-1)!.y) * actualScale < 3) return;
    if (tool === 'curve') setPending(point);
    else setDraft([...draft, point]);
  };
  const undo = () => {
    if (commentDraft || calloutDraft) return;
    if (calloutTarget) setCalloutTarget(null);
    else if (pending) { setPending(null); setClosingCurve(false); }
    else if (draft.length) setDraft(draft.slice(0, -1));
    else if (history.base || history.past.length) { dispatch({ type: 'undo' }); if (planChanged(state, history.base ?? history.past.at(-1)!)) setDirty(true); }
  };
  const redo = () => {
    if (!commentDraft && !calloutDraft && !calloutTarget && !draft.length && !history.base && history.future.length) {
      dispatch({ type: 'redo' });
      if (planChanged(state, history.future[0])) setDirty(true);
    }
  };
  /** Copies a room, either nudged on the same page or to the same place on another page. */
  const copyOverlay = (source: Overlay, targetPage: number) => {
    const target = pages[targetPage];
    if (!target) return;
    const sameAgain = targetPage === source.page;
    const vertices = offsetVertices(source.vertices, sameAgain ? 14 : 0, sameAgain ? 14 : 0, target.width, target.height);
    if (!vertices) { setNotice(`This room is larger than page ${targetPage + 1}, so it can't be copied there.`); return; }
    const dx = vertices[0].x - source.vertices[0].x, dy = vertices[0].y - source.vertices[0].y;
    const number = nextRoomNumber(state.overlays);
    const copy: Overlay = { id: uid(), page: targetPage, number, name: source.name.slice(0, 100), categoryId: source.categoryId, vertices,
      ...(source.labelPosition ? { labelPosition: { x: source.labelPosition.x + dx, y: source.labelPosition.y + dy } } : {}) };
    commit({ ...state, overlays: [...state.overlays, copy] });
    if (sameAgain) { setSelected(copy.id); setNotice(`Room duplicated as number ${number}. Drag its points to place it.`); }
    else setNotice(`Room copied to page ${targetPage + 1} as number ${number}.`);
  };
  const removeOverlay = (id: string) => { commit({ ...state, overlays: state.overlays.filter(o => o.id !== id) }); if (selected === id) setSelected(null); deletedNotice('Room'); };
  const updateOverlay = (update: Partial<Overlay>) => { if (chosen) commit({ ...state, overlays: state.overlays.map(o => o.id === chosen.id ? { ...o, ...update } : o) }); };
  const updateCategory = (id: string, update: Partial<Category>, live = false) => (live ? preview : commit)({ ...state, categories: state.categories.map(c => c.id === id ? { ...c, ...update } : c) });
  const saveLabel = () => {
    if (!editingCategory) return;
    if (!categoryLabel.trim()) { setNotice('A category needs a label. Its previous label has been kept.'); }
    else if (categoryLabel.trim() !== state.categories.find(c => c.id === editingCategory)?.label) updateCategory(editingCategory, { label: categoryLabel.trim() });
    setEditingCategory(null);
  };
  const saveProject = () => {
    if (!source || loading || draft.length || commentDraft || calloutDraft) return;
    try { checkProjectBudgets(state, filename, 'save'); } catch (e) { setError(e instanceof Error ? e.message : 'This project is too large to save.'); return; }
    const project: ProjectFile = { format: 'pdf-overlayer', version: projectVersion(state), filename, pdf: bytesToBase64(source), state };
    download(JSON.stringify(project), filename.replace(/\.pdf$/i, '') + '.planmark.json', 'application/json');
    setDirty(false); setSavedCommentChanges(state.commentChanges); setNotice('Project downloaded. Open this file later to continue editing.');
  };
  const exportPlan = async () => {
    if (!source || loading || draft.length || commentDraft || calloutDraft) return;
    setBusy('Exporting PDF'); setError(null);
    try {
      const { exportPdf } = await import('./pdfExport');
      const bytes = await exportPdf(source, state, pages, filename);
      const exportName = filename.replace(/\.pdf$/i, '').replace('Example · ', '').replace(/-overlays$/i, '') || 'Plan overlay';
      download(bytes, `${exportName}-overlays.pdf`, 'application/pdf');
      setNotice('PDF exported at the original page size. Print at Actual size / 100% to keep the scale. The PDF is final: save the project to edit it later.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Export failed. Please try again.'); }
    finally { setBusy(null); }
  };

  const placeCallout = (point: Point) => {
    if (calloutDraft || loading) return;
    if (!calloutTarget) { setCalloutTarget(point); return; }
    setCalloutDraft({ id: uid(), page, target: calloutTarget, box: point, text: '' });
    setCalloutTarget(null);
  };
  const updateCallout = (note: Callout) => {
    const callouts = state.callouts ?? [];
    commit({ ...state, callouts: callouts.some(item => item.id === note.id)
      ? callouts.map(item => item.id === note.id ? note : item) : [...callouts, note] });
  };
  const closeCalloutEditor = () => {
    setCalloutDraft(null); setTool('select');
    requestAnimationFrame(() => calloutToolRef.current?.focus());
  };
  const editCallout = (note: Callout) => {
    if (!loading && !commentDraft) setCalloutDraft(note);
  };
  const updateRoute = (id: string, update: Partial<Route>) =>
    commit({ ...state, routes: state.routes?.map(route => route.id === id ? { ...route, ...update } : route) });
  const removeRoute = (id: string) => { commit({ ...state, routes: state.routes?.filter(route => route.id !== id) }); setSelectedRoute(null); deletedNotice('Route'); };
  const updateCloud = (id: string, update: Partial<Cloud>) => commit({ ...state, clouds: state.clouds?.map(cloud => cloud.id === id ? { ...cloud, ...update } : cloud) });
  const removeCloud = (id: string) => { commit({ ...state, clouds: state.clouds?.filter(cloud => cloud.id !== id) }); setSelectedCloud(null); deletedNotice('Revision cloud'); };
  const placePoint = (position: Point) => {
    if (loading || calloutDraft || !info) return;
    const point: PlacedPoint = { id: uid(), page, typeId: pointType.id, position, quantity: 1 };
    commit({ ...state, pointTypes, points: [...(state.points ?? []), point] });
    setSelectedPoint(point.id);
  };
  const updatePointType = (id: string, update: Partial<PointType>, live = false) =>
    (live ? preview : commit)({ ...state, pointTypes: pointTypes.map(type => type.id === id ? { ...type, ...update } : type) });
  /** Adds a symbol from a pack as a point type (or reuses the one already added) and starts placing it. */
  const addSymbol = (pack: SymbolPack, symbol: SymbolDef) => {
    const key = symbolKey(pack, symbol);
    let type = pointTypes.find(t => t.symbolId === key);
    if (!type) {
      if (pointTypes.length >= POINT_LIMITS.types) { setNotice(`A project can have up to ${POINT_LIMITS.types} point types.`); return; }
      if (Object.keys(state.symbols ?? {}).length >= SYMBOL_LIMITS.used) { setNotice(`A project can use up to ${SYMBOL_LIMITS.used} symbols.`); return; }
      const color = pack.categories.find(c => c.id === symbol.category)?.color ?? '#333333';
      type = { id: uid(), code: symbol.code.slice(0, POINT_LIMITS.code), label: symbol.name.slice(0, POINT_LIMITS.label), color, symbolId: key };
      commit({ ...state, pointTypes: [...pointTypes, type], symbols: { ...state.symbols, [key]: symbol } });
    }
    setActivePointType(type.id); setSymbolsOpen(false); switchTool('point'); setSidebarOpen(false);
    setNotice(`Click the plan to place ${symbol.name.toLowerCase()} symbols. Change its colour beside it under Points.`);
  };
  /** Saves an edited point type, or adds a new one (no id) and makes it the type being placed. */
  const savePointType = (id: string | undefined, value: Omit<PointType, 'id'>) => {
    if (id) { commit({ ...state, pointTypes: pointTypes.map(type => type.id === id ? { ...type, ...value } : type) }); return; }
    if (pointTypes.length >= POINT_LIMITS.types) { setNotice(`A project can have up to ${POINT_LIMITS.types} point types.`); return; }
    const type: PointType = { id: uid(), ...value };
    commit({ ...state, pointTypes: [...pointTypes, type] });
    setActivePointType(type.id);
    setNotice(`${type.label} added. Click the plan to place it.`);
  };
  const saveRouteType = (id: string | undefined, value: Omit<RouteType, 'id'>) => {
    if (id) { commit({ ...state, routeTypes: routeTypes.map(type => type.id === id ? { ...type, ...value } : type) }); return; }
    if (routeTypes.length >= ROUTE_LIMITS.types) { setNotice(`A project can have up to ${ROUTE_LIMITS.types} route types.`); return; }
    const type: RouteType = { id: uid(), ...value };
    commit({ ...state, routeTypes: [...routeTypes, type] });
    setActiveRouteType(type.id);
    setNotice(`${type.label} added. Click the plan where it starts.`);
  };
  const removeRouteType = (id: string) => {
    if (state.routes?.some(route => route.typeId === id) || routeTypes.length <= 1) return;
    const types = routeTypes.filter(type => type.id !== id);
    commit({ ...state, routeTypes: types });
    if (activeRouteType === id) setActiveRouteType(types[0].id);
  };
  const removePointType = (id: string) => {
    if (state.points?.some(point => point.typeId === id) || pointTypes.length <= 1) return;
    const types = pointTypes.filter(type => type.id !== id);
    const symbols = Object.fromEntries(Object.entries(state.symbols ?? {}).filter(([key]) => types.some(type => type.symbolId === key)));
    commit({ ...state, pointTypes: types, symbols: Object.keys(symbols).length ? symbols : undefined });
    if (activePointType === id) setActivePointType(types[0].id);
  };
  const updatePoint = (id: string, update: Partial<PlacedPoint>) =>
    commit({ ...state, points: state.points?.map(point => point.id === id ? { ...point, ...update } : point) });
  const removePoint = (id: string) => { commit({ ...state, points: state.points?.filter(point => point.id !== id) }); setSelectedPoint(null); deletedNotice('Point'); };
  const removeCallout = () => {
    if (!chosenCallout || calloutDraft) return;
    commit({ ...state, callouts: state.callouts?.filter(note => note.id !== chosenCallout.id) });
    setSelectedCallout(null); deletedNotice('Callout');
  };

  const startComment = (value: CommentDraft | null) => {
    if (calloutDraft) return;
    if (value?.kind === 'add') setTool('select');
    setCommentDraft(value);
  };
  const selectComment = (comment: PdfComment) => {
    if (draft.length || loading || calloutDraft || tool === 'comment') return;
    setSelectedComment(comment.id);
    setSelection(null);
    if (comment.page !== page) changePage(comment.page);
  };
  const saveComment = (text: string, author: string) => {
    if (!commentDraft || loading) return;
    const changes = state.commentChanges ?? [];
    const date = new Date().toISOString();
    let change: CommentChange;
    if (commentDraft.kind === 'edit') {
      const id = commentDraft.comment.id;
      const previous = changes.find(item => item.id === id);
      change = previous?.kind === 'add' ? { ...previous, text, date } : { kind: 'edit', id, text, date };
    } else {
      const target = commentDraft.kind === 'add' ? commentDraft : commentDraft.comment;
      const targetInfo = pages[target.page];
      if (!target.point || !targetInfo) return;
      const point = { x: Math.max(0, Math.min(target.point.x, targetInfo.width)), y: Math.max(0, Math.min(target.point.y, targetInfo.height)) };
      change = { kind: 'add', id: 'new:' + uid(), text, author, date, page: target.page, point,
        ...(commentDraft.kind === 'reply' ? { replyTo: commentDraft.comment.id } : {}) };
      setCommentAuthor(author);
    }
    const index = changes.findIndex(item => item.id === change.id);
    commit({ ...state, commentChanges: index < 0 ? [...changes, change] : changes.map((item, i) => i === index ? change : item) });
    if (change.kind === 'add' && change.page !== page) changePage(change.page);
    setSelectedComment(change.id);
    setCommentDraft(null);
  };
  const submitComments = async () => {
    if (!source || loading || draft.length || commentDraft || calloutDraft || !state.commentChanges) return;
    setBusy('Writing comments'); setError(null);
    try {
      const { submitPdfComments } = await loadPdf();
      const bytes = await submitPdfComments(source, pages, state.commentChanges);
      download(bytes, filename.replace(/(?:-comments)?\.pdf$/i, '') + '-comments.pdf', 'application/pdf');
      setSavedCommentChanges(state.commentChanges);
      setNotice('PDF copy downloaded with your comments.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not write the PDF comments.');
    } finally { setBusy(null); }
  };
  const toggleComments = () => {
    if (calloutDraft) return;
    if (commentsOpen && commentDraft) {
      setNotice('Save or cancel the comment before closing the panel.');
      return;
    }
    if (tool === 'comment') setTool('select');
    if (tool === 'callout') { setTool('select'); setCalloutTarget(null); }
    if (commentsOpen) commentsToggleRef.current?.focus();
    else setSidebarOpen(false);
    setCommentsOpen(!commentsOpen);
  };

  const duplicateSelected = () => { if (chosen && !draft.length) copyOverlay(chosen, chosen.page); };
  const actionsRef = useRef({ undo, redo, finishShape, cancelDraft, saveProject, removeOverlay, removeCallout, removePoint, removeRoute, removeCloud, switchTool, duplicateSelected });
  actionsRef.current = { undo, redo, finishShape, cancelDraft, saveProject, removeOverlay, removeCallout, removePoint, removeRoute, removeCloud, switchTool, duplicateSelected };
  const contextRef = useRef({ selected, chosenCallout, chosenPoint, chosenRoute, chosenCloud, calloutDraft, draft, loading, helpOpen: helpOpen || projectOpen, tool });
  contextRef.current = { selected, chosenCallout, chosenPoint, chosenRoute, chosenCloud, calloutDraft, draft, loading, helpOpen: helpOpen || projectOpen, tool };
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      // Typing fields keep their keys; a ticked checkbox should not block tool shortcuts.
      const toggle = target instanceof HTMLInputElement && (target.type === 'checkbox' || target.type === 'radio');
      if ((/INPUT|TEXTAREA|SELECT/.test(target.tagName) && !toggle) || target.isContentEditable) return;
      const ctx = contextRef.current;
      if (ctx.calloutDraft) return;
      if (e.key === 'Escape') {
        actionsRef.current.cancelDraft(); setSelection(null); setCalloutTarget(null); setHelpOpen(false); setSidebarOpen(false);
        if (ctx.tool === 'comment' || ctx.tool === 'callout' || ctx.tool === 'point' || ctx.tool === 'scale' || ctx.tool === 'cloud') setTool('select');
        return;
      }
      if (ctx.loading || ctx.helpOpen) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? actionsRef.current.redo() : actionsRef.current.undo(); }
      else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); actionsRef.current.saveProject(); }
      else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') { if (ctx.selected) { e.preventDefault(); actionsRef.current.duplicateSelected(); } }
      else if (e.key === 'Enter' && ctx.draft.length) { e.preventDefault(); actionsRef.current.finishShape(); }
      else if (e.key === 'Backspace' && ctx.draft.length) { e.preventDefault(); actionsRef.current.undo(); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && ctx.selected) { e.preventDefault(); actionsRef.current.removeOverlay(ctx.selected); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && ctx.chosenCallout) { e.preventDefault(); actionsRef.current.removeCallout(); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && ctx.chosenPoint) { e.preventDefault(); actionsRef.current.removePoint(ctx.chosenPoint.id); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && ctx.chosenRoute) { e.preventDefault(); actionsRef.current.removeRoute(ctx.chosenRoute.id); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && ctx.chosenCloud) { e.preventDefault(); actionsRef.current.removeCloud(ctx.chosenCloud.id); }
      else if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        const match = TOOLS.find(t => t.key.toLowerCase() === e.key.toLowerCase());
        if (match) actionsRef.current.switchTool(match.id);
        else if (e.key.toLowerCase() === 'm') actionsRef.current.switchTool('scale');
        else if (e.key === '?') setHelpOpen(true);
      }
    };
    window.addEventListener('keydown', handleKey); return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const changePage = (next: number) => {
    if (calloutDraft) return;
    if (draft.length) { setNotice('Finish or cancel your shape before changing pages.'); return; }
    setPage(next); setSelection(null); setCalloutTarget(null); setZoom(null);
  };
  const zoomBy = (factor: number) => setZoom(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, actualScale * factor)));
  const setLegendVisible = (visible: boolean) => { if (info) commit({ ...state, legends: { ...state.legends, [page]: { ...getLegend(state, page, info, legendTitle), visible } } }); };
  const pointsText = (n: number) => `${n} point${n === 1 ? '' : 's'}`;
  // Tool-specific hints come before the generic room hint, so a route, rectangle or scale line never
  // tells the user to click its first point to close.
  const instruction = calloutDraft ? 'Enter the note you want printed on the plan.'
    : tool === 'callout' ? (calloutTarget ? 'Click where the note box should go. Esc cancels.' : 'Click the spot the arrow should point to.')
    : tool === 'comment' ? 'Click the plan to place a comment. Esc cancels.'
    : pending ? 'Click to place the curve bend. Backspace removes the endpoint.'
    : tool === 'cloud' ? (draft.length ? 'Click the opposite corner of the cloud. Esc cancels.' : 'Click one corner of the area that changed, then the opposite corner.')
    : tool === 'route' ? (draft.length ? `${pointsText(draft.length)} · Click to add bends. Press Enter, or click the last point again, to finish.` : `Click where the ${routeType.label.toLowerCase()} starts.`)
    : tool === 'scale' ? (scaleEntry !== null ? 'Type the real distance between the two points.' : draft.length ? 'Click the second point of a known distance.' : 'Click one end of a distance you know, such as a dimension line.')
    : tool === 'rect' ? (draft.length ? 'Click the opposite corner. Esc cancels.' : 'Click one corner of the room. Points snap to nearby rooms; hold Alt to stop snapping.')
    : draft.length ? `${pointsText(draft.length)} · Click the first point or press Enter to close the room.`
    : tool === 'line' ? 'Click the corners of a room. Return to the first point to close.'
    : tool === 'curve' ? 'Click a start point, then a curve endpoint and its bend.'
    : tool === 'hand' ? 'Drag the plan to move around. Use + and −, or Ctrl/Cmd and scroll, to zoom.'
    : chosen ? 'Drag white points to adjust corners; gold handles adjust curves.'
    : tool === 'point' ? `Click to place a ${pointType.label.toLowerCase()}. Drag a point to move it; Esc finishes.`
    : chosenPoint ? 'Drag the point to move it. Edit its details on the right.'
    : chosenRoute ? 'Edit the route on the right, or press Delete to remove it.'
    : chosenCallout ? 'Drag the box or arrow tip to reposition the callout.'
    : commentsOpen ? 'Select a comment to find it on the plan.'
    : 'Click anything on the plan to select it, or choose a drawing tool.';
  const overlapKey = info ? (() => { const l = getLegend(state, page, info, legendTitle); return `${page}:${Math.round(l.x)},${Math.round(l.y)}`; })() : '';
  const toolName = tool === 'scale' ? 'Page scale' : tool === 'comment' ? 'Comment' : TOOLS.find(t => t.id === tool)?.label ?? 'Select';
  const selectionName = chosen ? `Room ${numbers.get(chosen.id) ?? ''} · ${chosen.name}`
    : chosenPoint ? `Point · ${pointTypes.find(t => t.id === chosenPoint.typeId)?.label ?? 'Point'}`
    : chosenRoute ? `Route · ${routeTypes.find(t => t.id === chosenRoute.typeId)?.label ?? 'Route'}`
    : chosenCallout ? 'Callout' : chosenCloud ? 'Revision cloud' : 'Nothing selected';
  const pickerDisabled = draft.length > 0 || !!calloutDraft;
  const pointTypeBlocked = (id: string) => state.points?.some(point => point.typeId === id) ? 'This type is placed on the plan. Delete those points before removing it.' : pointTypes.length <= 1 ? 'A project needs at least one point type.' : null;
  const routeTypeBlocked = (id: string) => state.routes?.some(route => route.typeId === id) ? 'This type is drawn on the plan. Delete those routes before removing it.' : routeTypes.length <= 1 ? 'A project needs at least one route type.' : null;
  const editingPointType = typeForm?.kind === 'point' && tool === 'point' ? typeForm : null;
  const editingRouteType = typeForm?.kind === 'route' && tool === 'route' ? typeForm : null;
  // What the active tool will place, with a picker to change it, so the user never has to find it in the side panel.
  const toolOptions = tool === 'line' || tool === 'curve' || tool === 'rect' ? <div className="point-type-list inspector-picker" role="group" aria-label="Colour category for new rooms">
      <p className="inspector-label">New rooms use</p>
      {state.categories.map(c => <button key={c.id} type="button" className={`point-type ${c.id === category.id ? 'active' : ''}`} aria-pressed={c.id === category.id} disabled={pickerDisabled} onClick={() => setActiveCategory(c.id)}>
        <span className="inspector-swatch" style={{ background: c.color }}/><span>{c.label}</span></button>)}
    </div>
    : tool === 'point' ? <div className="point-type-list inspector-picker" role="group" aria-label="Point type to place">
      <p className="inspector-label">Placing</p>
      {pointTypes.map(type => { const symbol = type.symbolId ? state.symbols?.[type.symbolId] : undefined;
        return editingPointType?.id === type.id ? <TypeEditor key={type.id} kind="point" value={type} removeBlocked={pointTypeBlocked(type.id)} onCancel={() => setTypeForm(null)}
            onSave={value => { savePointType(type.id, value); setTypeForm(null); }} onRemove={() => { removePointType(type.id); setTypeForm(null); }}/>
          : <div key={type.id} className="inspector-type-row">
          <button type="button" className={`point-type ${type.id === pointType.id ? 'active' : ''}`} aria-pressed={type.id === pointType.id} disabled={pickerDisabled} onClick={() => setActivePointType(type.id)}>
            {symbol ? <svg className="point-symbol" viewBox="-16 -16 32 32" width="26" height="26" aria-hidden="true"><SymbolGraphic symbol={symbol} color={type.color} placement={{ position: { x: 0, y: 0 }, size: 0.95 }}/></svg>
              : <span className="point-code" style={{ color: type.color, borderColor: type.color }}>{type.code}</span>}<span>{type.label}</span></button>
          <IconButton label={`Edit ${type.label} type`} disabled={pickerDisabled} onClick={() => setTypeForm({ kind: 'point', id: type.id })}><Pencil size={12}/></IconButton>
        </div>; })}
      {editingPointType && !editingPointType.id ? <TypeEditor kind="point" value={{ code: '', label: '', color: '#7C3AED' }} onCancel={() => setTypeForm(null)} onSave={value => { savePointType(undefined, value); setTypeForm(null); }}/>
        : <div className="inspector-links">
          <button type="button" className="text-button inspector-link" disabled={pickerDisabled || pointTypes.length >= POINT_LIMITS.types} onClick={() => setTypeForm({ kind: 'point' })}><Plus size={13}/> Add point type</button>
          <button type="button" className="text-button inspector-link" disabled={!source || pickerDisabled} onClick={() => setSymbolsOpen(true)}><Shapes size={13}/> Add from symbol library</button>
        </div>}
    </div>
    : tool === 'route' ? <div className="point-type-list inspector-picker" role="group" aria-label="Route type to draw">
      <p className="inspector-label">Drawing</p>
      {routeTypes.map(type => editingRouteType?.id === type.id ? <TypeEditor key={type.id} kind="route" value={type} removeBlocked={routeTypeBlocked(type.id)} onCancel={() => setTypeForm(null)}
          onSave={value => { saveRouteType(type.id, value); setTypeForm(null); }} onRemove={() => { removeRouteType(type.id); setTypeForm(null); }}/>
        : <div key={type.id} className="inspector-type-row">
        <button type="button" className={`point-type ${type.id === routeType.id ? 'active' : ''}`} aria-pressed={type.id === routeType.id} disabled={pickerDisabled} onClick={() => setActiveRouteType(type.id)}>
          <svg className="route-sample" width="38" height="10" aria-hidden="true"><line x1="1" y1="5" x2="37" y2="5" stroke={type.color} strokeWidth="2.5" strokeDasharray={type.dash.map(n => n * 1.2).join(' ') || undefined}/></svg><span>{type.label}</span></button>
        <IconButton label={`Edit ${type.label} type`} disabled={pickerDisabled} onClick={() => setTypeForm({ kind: 'route', id: type.id })}><Pencil size={12}/></IconButton>
      </div>)}
      {editingRouteType && !editingRouteType.id ? <TypeEditor kind="route" value={{ label: '', color: '#7C3AED', dash: [] }} onCancel={() => setTypeForm(null)} onSave={value => { saveRouteType(undefined, value); setTypeForm(null); }}/>
        : <div className="inspector-links"><button type="button" className="text-button inspector-link" disabled={pickerDisabled || routeTypes.length >= ROUTE_LIMITS.types} onClick={() => setTypeForm({ kind: 'route' })}><Plus size={13}/> Add route type</button></div>}
    </div>
    : tool === 'scale' ? <div className="inspector-picker">
      <p className="inspector-label">Current scale: {pageScale ? pageScale.source : 'not set'}</p>
      <p className="inspector-note">Or type the drawing scale, if the PDF is printed at true size:</p>
      <div className="scale-actions"><ScaleRatioInput key={`inspector-${page}`} onApply={ratio => { applyScale(scaleFromRatio(ratio)); cancelDraft(); setTool('select'); setNotice(`Scale set for page ${page + 1}: 1:${ratio}.`); }}/></div>
    </div>
    : tool === 'cloud' ? <p className="inspector-note">New clouds are tagged {state.projectInfo?.revision?.trim() ? `“${state.projectInfo.revision.trim()}”` : 'with no revision'}. Set the revision in <button type="button" className="text-button inline-link" onClick={() => setProjectOpen(true)}>Project details</button>.</p>
    : null;
  // Shown as a pill at the top of the plan while a tool is in use, where the user is looking.
  const showToolHint = !!info && !loading && !calloutDraft && (tool !== 'select' || draft.length > 0);

  return <div className="app" onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDropping(true); } }} onDrop={e => { e.preventDefault(); setDropping(false); void openFile(e.dataTransfer.files[0]); }}>
    <input ref={fileRef} className="visually-hidden" type="file" accept=".pdf,.planmark.json,.overlayer.json,.json,.dxf,application/pdf,application/json" aria-label="Open PDF or project" onChange={e => { void openFile(e.target.files?.[0]); e.target.value = ''; }}/>
    <header className="app-header">
      <div className="brand"><span className="brand-mark"><Layers2 size={22} strokeWidth={1.5}/></span><span>PlanMark <strong>AV</strong><small>Plan mark-up for AV.</small></span></div>
      <div className="document-name"><button type="button" className="document-button" title="Project details: title, drawing number, revision and issue" aria-label="Project details" disabled={!info} onClick={() => setProjectOpen(true)}><FileText size={15}/><span>{filename || 'No plan open'}</span><Pencil size={11} className="document-edit"/></button>{unsaved && <span className="unsaved-label" role="status" aria-label="Unsaved changes" title="Changes not yet saved to a project file"><span className="unsaved-dot" aria-hidden="true"/>Unsaved</span>}</div>
      <div className="header-actions"><ThemeControl/><button className="secondary-button open-button" aria-label="Open" title="Open a PDF, a saved .planmark.json project, or a text DXF" onClick={() => fileRef.current?.click()} disabled={loading}><FolderOpen size={16}/><span>Open</span></button>
        <button className="secondary-button save-button" aria-label="Save editable project (⌘/Ctrl S)" title="Save an editable .planmark.json project to continue later (⌘/Ctrl S)" onClick={saveProject} disabled={!source || loading || draft.length > 0 || !!commentDraft || !!calloutDraft}><Save size={16}/><span>Save project</span></button>
        <button className="primary-button export-button" onClick={() => void exportPlan()} disabled={!source || loading || draft.length > 0 || !!commentDraft || !!calloutDraft}>{busy === 'Exporting PDF' ? <LoaderCircle size={16} className="spin"/> : <ArrowDownToLine size={16}/>}<span>{busy === 'Exporting PDF' ? 'Exporting…' : 'Export PDF'}</span></button>
        <ExportMenu disabled={!source || loading || draft.length > 0 || !!commentDraft || !!calloutDraft} onCad={() => setDwgOpen(true)} onSchedule={() => setScheduleOpen(true)}/>
      </div>
    </header>
    <div className="editor-body">
      {sidebarOpen && <button className="sidebar-scrim" aria-label="Close colour panel" onClick={() => setSidebarOpen(false)}/>}
      <aside className={`sidebar ${sidebarOpen ? 'is-open' : ''}`} aria-label="Colours and rooms" inert={loading || undefined}>
        <div className="sidebar-heading"><h1 className="visually-hidden">Plan settings</h1><IconButton label="Close colour panel" className="mobile-sidebar-close" onClick={() => setSidebarOpen(false)}><PanelLeftClose size={17}/></IconButton></div>
        <section className="category-section" aria-labelledby="category-heading">
          <div className="section-heading"><h2 id="category-heading">Colour key</h2><IconButton label="Add category" disabled={state.categories.length >= 100 || draft.length > 0} onClick={() => {
            const id = uid(); const label = `Category ${state.categories.length + 1}`;
            commit({ ...state, categories: [...state.categories, { id, label, color: '#9677B0', opacity: 0.3 }] }); setActiveCategory(id); setEditingCategory(id); setCategoryLabel(label);
          }}><Plus size={16}/></IconButton></div>
          <div className="category-list">
            {state.categories.map(c => <div className={`category-row ${activeCategory === c.id ? 'active' : ''}`} key={c.id}>
              <label className="color-input-wrap" style={{ '--swatch': c.color } as React.CSSProperties} title={`Change ${c.label} colour`}><input type="color" aria-label={`${c.label} colour`} value={c.color} ref={settleOnChange} onBlur={settleEdit} onChange={e => updateCategory(c.id, { color: e.target.value }, true)}/></label>
              {editingCategory === c.id ? <input autoFocus className="category-label-input" aria-label="Category label" value={categoryLabel} maxLength={80} onChange={e => setCategoryLabel(e.target.value)} onBlur={saveLabel} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } else if (e.key === 'Escape') { e.preventDefault(); setEditingCategory(null); } }}/>
                : <button className="category-select" disabled={draft.length > 0} onClick={() => setActiveCategory(c.id)} aria-pressed={activeCategory === c.id}><span>{c.label}</span><span className="category-count">{state.overlays.filter(o => o.categoryId === c.id).length}</span></button>}
              <IconButton label={`Edit ${c.label} label`} className="category-edit" onClick={() => { setEditingCategory(c.id); setCategoryLabel(c.label); }}><Pencil size={12}/></IconButton>
              {state.categories.length > 1 && !state.overlays.some(o => o.categoryId === c.id) && <IconButton label={`Remove ${c.label}`} className="category-edit category-remove" disabled={draft.length > 0} onClick={() => commit({ ...state, categories: state.categories.filter(item => item.id !== c.id) })}><Trash2 size={12}/></IconButton>}
            </div>)}
          </div>
          <div className="opacity-control"><label htmlFor="opacity">Opacity <output>{Math.round(category.opacity * 100)}%</output></label><input id="opacity" aria-label={`${category.label} opacity`} type="range" min="5" max="85" step="1" value={Math.round(category.opacity * 100)} ref={settleOnChange} onBlur={settleEdit} onChange={e => updateCategory(category.id, { opacity: Number(e.target.value) / 100 }, true)}/><div className="opacity-captions"><span>Subtle</span><span>Solid</span></div></div>
          <label className="pattern-toggle"><input type="checkbox" checked={!!state.patterns} onChange={e => commit({ ...state, patterns: e.target.checked || undefined })}/>
            <span>Black and white patterns<small>Hatch each category so rooms stay distinct when printed or copied in black and white.</small></span></label>
          
        </section>
        <section className="rooms-section" aria-labelledby="rooms-heading">
          <div className="section-heading"><h2 id="rooms-heading">Rooms <span>{currentOverlays.length}</span></h2><span className="subtle-label">This page</span></div>
          <div className="room-list">
            {currentOverlays.length ? currentOverlays.map(o => <div className={`room-row ${selected === o.id ? 'selected' : ''} ${o.hidden ? 'hidden-room' : ''}`} key={o.id}>
              <button className="room-select" onClick={() => { if (calloutDraft) return; if (draft.length) { setNotice('Finish or cancel your shape before selecting a room.'); return; } setSelected(o.id); setSelectedCallout(null); setCalloutTarget(null); setTool('select'); }} aria-pressed={selected === o.id}><span className="room-number" aria-hidden="true" style={{ borderColor: state.categories.find(c => c.id === o.categoryId)?.color }}>{numbers.get(o.id)}</span><span>{o.name}</span></button>
              <IconButton label={`${o.hidden ? 'Show' : 'Hide'} ${o.name}`} onClick={() => commit({ ...state, overlays: state.overlays.map(item => item.id === o.id ? { ...item, hidden: !item.hidden } : item) })}>{o.hidden ? <EyeOff size={14}/> : <Eye size={14}/>}</IconButton>
            </div>) : <div className="room-empty"><VectorSquare size={20}/><p>No rooms marked yet.</p><button onClick={() => { switchTool('line'); setSidebarOpen(false); }}>Draw your first room <ArrowRight size={12}/></button></div>}
          </div>
          
        </section>
        <section className="points-section" aria-labelledby="points-heading">
          <div className="section-heading"><h2 id="points-heading">Points <span>{state.points?.filter(point => point.page === page).length ?? 0}</span></h2><span className="subtle-label">This page</span><IconButton label="Add point type" disabled={!info || draft.length > 0 || !!calloutDraft} onClick={() => { switchTool('point'); setTypeForm({ kind: 'point' }); setSidebarOpen(false); }}><Plus size={16}/></IconButton></div>
          <div className="point-type-list" role="group" aria-label="Point types">
            {pointTypes.map(type => {
              const count = pointCounts(state.points ?? [], pointTypes, page).find(item => item.type.id === type.id)?.count ?? 0;
              const symbol = type.symbolId ? state.symbols?.[type.symbolId] : undefined;
              return <div key={type.id} className="point-type-row">
                <label className="color-input-wrap point-color" style={{ '--swatch': type.color } as React.CSSProperties} title={`Change ${type.label} colour`}>
                  <input type="color" aria-label={`${type.label} colour`} value={type.color} ref={settleOnChange} onBlur={settleEdit} onChange={e => updatePointType(type.id, { color: e.target.value }, true)}/>
                </label>
                <button className={`point-type ${tool === 'point' && type.id === pointType.id ? 'active' : ''}`} aria-pressed={tool === 'point' && type.id === pointType.id}
                  disabled={draft.length > 0 || !!calloutDraft} onClick={() => { setActivePointType(type.id); switchTool('point'); setSidebarOpen(false); }}>
                  {symbol ? <svg className="point-symbol" viewBox="-16 -16 32 32" width="26" height="26" aria-hidden="true"><SymbolGraphic symbol={symbol} color={type.color} placement={{ position: { x: 0, y: 0 }, size: 0.95 }}/></svg>
                    : <span className="point-code" style={{ color: type.color, borderColor: type.color }}>{type.code}</span>}<span>{type.label}</span><span className="category-count">{count}</span>
                </button>
              </div>;
            })}
          </div>
          <div className="point-actions">
            <button className="secondary-button schedule-button" disabled={!source || loading || draft.length > 0} onClick={() => setSymbolsOpen(true)}><Shapes size={14}/> Symbol library</button>
            <button className="secondary-button schedule-button" disabled={!source || loading} onClick={() => setScheduleOpen(true)}><ListChecks size={14}/> Schedule and counts</button>
          </div>
          
        </section>
        <section className="points-section routes-section" aria-labelledby="routes-heading">
          <div className="section-heading"><h2 id="routes-heading">Routes <span>{state.routes?.filter(route => route.page === page).length ?? 0}</span></h2><span className="subtle-label">This page</span><IconButton label="Add route type" disabled={!info || draft.length > 0 || !!calloutDraft} onClick={() => { switchTool('route'); setTypeForm({ kind: 'route' }); setSidebarOpen(false); }}><Plus size={16}/></IconButton></div>
          <div className="point-type-list" role="group" aria-label="Route types">
            {routeTypes.map(type => {
              const routes = state.routes?.filter(route => route.page === page && route.typeId === type.id) ?? [];
              const total = routes.reduce((sum, route) => sum + polylineLength(route.vertices), 0);
              return <button key={type.id} className={`point-type ${tool === 'route' && type.id === routeType.id ? 'active' : ''}`} aria-pressed={tool === 'route' && type.id === routeType.id}
                disabled={draft.length > 0 || !!calloutDraft} onClick={() => { setActiveRouteType(type.id); switchTool('route'); setSidebarOpen(false); }}>
                <svg className="route-sample" width="38" height="10" aria-hidden="true"><line x1="1" y1="5" x2="37" y2="5" stroke={type.color} strokeWidth="2.5" strokeDasharray={type.dash.map(n => n * 1.2).join(' ') || undefined}/></svg>
                <span>{type.label}</span><span className="category-count">{routes.length ? (pageScale ? formatLength(total * pageScale.metresPerPoint) : routes.length) : 0}</span>
              </button>;
            })}
          </div>
          
        </section>
        <section className="points-section scale-section" aria-labelledby="scale-heading">
          <div className="section-heading"><h2 id="scale-heading">Page scale</h2><span className="subtle-label">{pageScale ? pageScale.source : 'Not set'}</span></div>
          <p className="scale-hint">Needed for room areas and route lengths. Measure a known distance on the plan, or type the drawing scale if the PDF is printed at true size.</p>
          <div className="scale-actions">
            <button className="secondary-button" disabled={!info || draft.length > 0 || !!calloutDraft} onClick={() => { switchTool('scale'); setSidebarOpen(false); }}><Ruler size={13}/> Measure</button>
            <ScaleRatioInput key={page} onApply={ratio => { applyScale(scaleFromRatio(ratio)); setNotice(`Scale set for page ${page + 1}: 1:${ratio}.`); }}/>
            {pageScale && <button className="text-button" onClick={() => applyScale(null)}>Clear</button>}
          </div>
        </section>
        <section className="legend-section" aria-labelledby="legend-heading"><div className="section-heading"><h2 id="legend-heading">Plan legend</h2><button type="button" role="switch" aria-checked={info ? getLegend(state, page, info, legendTitle).visible : true} aria-label="Show legend on this page" className="switch" onClick={() => info && setLegendVisible(!getLegend(state, page, info, legendTitle).visible)}><span/></button></div><p>Included in your PDF. Drag it on the plan to reposition.</p><span className="legend-note">Numbered rooms are grouped by category. Drag a room number to reposition it.</span>{info && <LegendFields key={page} legend={getLegend(state, page, info, legendTitle)}
          inherited={Object.fromEntries(LEGEND_TEXT_FIELDS.map(field => [field, legendText({ ...state, legends: {} }, page, field, legendTitle)])) as Record<LegendTextField, string>}
          onChange={update => commit({ ...state, legends: { ...state.legends, [page]: { ...getLegend(state, page, info, legendTitle), ...update } } })}
          onReset={() => { const { title: _t, subtitle: _s, note: _n, footer: _f, ...rest } = getLegend(state, page, info, legendTitle); commit({ ...state, legends: { ...state.legends, [page]: rest } }); }}/>}
        {info && <LegendParts key={`parts-${page}`} legend={getLegend(state, page, info, legendTitle)} onChange={hide => commit({ ...state, legends: { ...state.legends, [page]: { ...getLegend(state, page, info, legendTitle), hide } } })}/>}
        {legendOverlap && <p className="legend-warning" role="note">The legend covers part of the drawing on this page. Drag it on the plan to a clear area, or show fewer sections.</p>}
        <ProjectFields info={state.projectInfo ?? {}} defaultTitle={legendTitle} onChange={update => commit({ ...state, projectInfo: { ...state.projectInfo, ...update } })}/></section>
        <div className="sidebar-footer"><ShieldCheck size={14}/><span>Your files stay in your browser.</span></div>
      </aside>
      <main className="workspace">
        <div className="workspace-toolbar"><div className="drawing-tools"><IconButton label="Show colours and rooms" className="sidebar-toggle" onClick={() => setSidebarOpen(!sidebarOpen)}><Menu size={18}/></IconButton><div className="tool-group" role="toolbar" aria-label="Drawing tools">{TOOLS.map(t => <button key={t.id} ref={t.id === 'callout' ? calloutToolRef : undefined} className={`tool-button ${tool === t.id ? 'is-active' : ''}`} aria-label={`${t.label} (${t.key})`} title={`${t.label} (${t.key})`} aria-pressed={tool === t.id} disabled={loading || !!commentDraft || !!calloutDraft || (t.id === 'callout' && !info)} onClick={() => switchTool(t.id)}>{t.icon}<span>{t.label}</span><kbd className="tool-key" aria-hidden="true">{t.key}</kbd></button>)}</div><span className="toolbar-divider"/><IconButton label="Undo (⌘/Ctrl Z)" disabled={loading || !!commentDraft || !!calloutDraft || (!history.past.length && !history.base && !draft.length && !calloutTarget)} onClick={undo}><Undo2 size={16}/></IconButton><IconButton label="Redo (⌘/Ctrl Shift Z)" disabled={loading || !!commentDraft || !!calloutDraft || !history.future.length || !!history.base || draft.length > 0 || !!calloutTarget} onClick={redo}><Redo2 size={16}/></IconButton></div><div className="review-tools"><button className={'tool-button comments-toggle' + (commentsOpen ? ' is-active' : '')} aria-label="Comments" title="Comments" aria-pressed={commentsOpen} onClick={toggleComments} disabled={!pdf || loading || !!calloutDraft}><MessageSquare size={17}/></button><IconButton label="Drawing help" onClick={() => setHelpOpen(true)}><CircleHelp size={17}/></IconButton></div></div>
        <div className="document-toolbar"><div className="page-controls"><IconButton label="Previous page" disabled={loading || page === 0 || draft.length > 0 || !!calloutDraft} onClick={() => changePage(page - 1)}><ArrowLeft size={14}/></IconButton><span>Page <select aria-label="PDF page" value={page} disabled={loading || draft.length > 0 || !!calloutDraft} onChange={e => changePage(Number(e.target.value))}>{pages.map((_, i) => <option key={i} value={i}>{i + 1}</option>)}</select> of {pages.length || '—'}</span><IconButton label="Next page" disabled={loading || page >= pages.length - 1 || draft.length > 0 || !!calloutDraft} onClick={() => changePage(page + 1)}><ArrowRight size={14}/></IconButton></div><div className="zoom-controls"><button type="button" className={`scale-button ${pageScale ? '' : 'is-unset'}`} title="Set the page scale, needed for room areas and route lengths" disabled={!info || draft.length > 0 || !!calloutDraft} onClick={() => switchTool('scale')}><Ruler size={13}/><span>{pageScale ? `Scale ${pageScale.source}` : 'Scale not set'}</span></button><span className="toolbar-divider"/><IconButton label="Zoom out" disabled={!info || actualScale <= 0.1} onClick={() => zoomBy(1 / 1.25)}><Minus size={14}/></IconButton><span className="zoom-value">{Math.round(actualScale * 100)}%</span><IconButton label="Zoom in" disabled={!info || actualScale >= 5} onClick={() => zoomBy(1.25)}><Plus size={14}/></IconButton><span className="toolbar-divider"/><button className={`fit-button ${zoom === null ? 'is-fit' : ''}`} onClick={() => setZoom(null)} disabled={!info}><Maximize size={13}/><span>Fit page</span></button></div></div>
        {restoreOffer && !loading && <div className="demo-banner restore-banner" role="region" aria-label="Restore unsaved work"><span><span className="example-badge">Unsaved work</span><span className="demo-text">{restoreOffer.filename} from {new Date(restoreOffer.savedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })} was kept in this browser.</span></span><span className="restore-actions"><button onClick={() => void restoreAutosave()}>Restore <ArrowRight size={13}/></button><button onClick={discardAutosave}>Discard</button></span></div>}
        {isDemo && !restoreOffer && <div className="demo-banner"><span><span className="example-badge">Example plan</span><span className="demo-text">Try the tools on this example, then open your own plan.</span></span><button onClick={() => fileRef.current?.click()} disabled={loading}>Open your plan <ArrowRight size={13}/></button></div>}
        <div className="canvas-container"><div className="plan-area"><PlanCanvas legendTitle={legendTitle} pdf={pdf} info={info} page={page} state={state} tool={tool} zoom={zoom} onScale={setActualScale} onZoom={setZoom} selected={selected} onSelect={id => { setSelected(id); setSelectedCallout(null); if (id) setActiveCategory(state.overlays.find(o => o.id === id)?.categoryId ?? category.id); }} onCommit={commit} draft={draft} pending={pending} closingCurve={closingCurve} color={tool === 'route' ? routeType.color : tool === 'scale' ? '#C2410C' : tool === 'cloud' ? CLOUD_COLOR : state.categories.find(c => c.id === (draft.length ? draftCategory.current : category.id))?.color ?? category.color} opacity={category.opacity} onPoint={addPoint} comments={commentsOpen ? comments : undefined} selectedComment={selectedComment} onCommentSelect={selectComment} onCommentPoint={point => startComment({ kind: 'add', page, point })}
          calloutTarget={calloutTarget} calloutDraft={calloutDraft} selectedCallout={selectedCallout}
          selectedRoute={selectedRoute} onRouteSelect={setSelectedRoute} selectedCloud={selectedCloud} onCloudSelect={setSelectedCloud}
          selectedPoint={selectedPoint} onPointPlace={placePoint} onPointSelect={setSelectedPoint} onPointMove={(id, position) => updatePoint(id, { position })}
          onCalloutPoint={placeCallout} onCalloutSelect={id => { setSelectedCallout(id); setSelected(null); }}
          onCalloutEdit={editCallout} onCalloutMove={updateCallout}
          onOpen={() => fileRef.current?.click()} onError={setError} onLegendOverlap={setLegendOverlap}/>
          
          {calloutDraft ? <CalloutEditor key={calloutDraft.id} anchor={calloutDraft.text ? `[data-callout-id="${calloutDraft.id}"]` : '[data-callout-draft]'} initialText={calloutDraft.text} onCancel={closeCalloutEditor} onSave={text => {
            if (text !== calloutDraft.text) updateCallout({ ...calloutDraft, text });
            setSelectedCallout(calloutDraft.id);
            closeCalloutEditor();
          }}/> : null}
          
          {showToolHint && <div className="tool-hint" aria-live="polite">{instruction}</div>}
          {legendOverlap && !showToolHint && !draft.length && overlapDismissed !== overlapKey && <div className="legend-overlap" role="status">
            <span>The legend covers part of the drawing. Drag it to a clear area of the plan.</span>
            <button type="button" className="text-button" onClick={() => setOverlapDismissed(overlapKey)}>Keep it here</button>
          </div>}
          {draft.length > 0 && tool !== 'scale' && <div className="draft-bar"><span className="drawing-dot"/><span>{tool === 'route' ? 'Drawing route' : 'Drawing room'} <strong>{pointsText(draft.length)}</strong></span><button className="draft-cancel" onClick={cancelDraft}>Cancel <kbd>Esc</kbd></button>
            {tool === 'route' ? <button className="primary-button" disabled={draft.length < 2} onClick={finishRoute}><Check size={14}/> Finish route <kbd>↵</kbd></button>
              : <button className="primary-button" disabled={!validShape(draft) || !!pending} onClick={() => finishShape()}><Check size={14}/> Close shape <kbd>↵</kbd></button>}</div>}
          {tool === 'scale' && scaleEntry !== null && <form className="draft-bar scale-entry" onSubmit={e => { e.preventDefault(); confirmScale(); }}>
            <label htmlFor="scale-distance">Real distance</label>
            <input id="scale-distance" autoFocus value={scaleEntry} placeholder="e.g. 5 m or 4800 mm" onChange={e => setScaleEntry(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); cancelDraft(); setTool('select'); } }}/>
            <button type="button" className="draft-cancel" onClick={() => { cancelDraft(); setTool('select'); }}>Cancel</button>
            <button className="primary-button"><Check size={14}/> Set scale</button>
          </form>}
          {loading && <div className="busy-overlay" role="status"><LoaderCircle size={23} className="spin"/><span>{busy}…</span></div>}
        </div>
        <aside className={`inspector ${chosen || chosenPoint || chosenRoute || chosenCallout || chosenCloud || commentsOpen || toolOptions ? 'has-content' : ''}`} aria-label="Inspector" inert={loading || undefined}>
          <div className="inspector-tabs">
            <button type="button" className={`inspector-tab ${commentsOpen ? '' : 'is-active'}`} aria-pressed={!commentsOpen} onClick={() => { if (commentsOpen) toggleComments(); }} disabled={!!calloutDraft}>Properties</button>
            <button type="button" ref={commentsToggleRef} className={`inspector-tab ${commentsOpen ? 'is-active' : ''}`} aria-label="Comments" aria-pressed={commentsOpen} aria-expanded={commentsOpen} aria-controls={commentsOpen ? 'pdf-comments' : undefined} onClick={() => { if (!commentsOpen) toggleComments(); }} disabled={!pdf || loading || !!calloutDraft}><MessageSquare size={14}/> Comments{comments.length ? <span className="category-count">{comments.length}</span> : null}</button>
          </div>
          {commentsOpen && info ? <CommentsPanel comments={comments} page={page} selected={selectedComment}
            draft={commentDraft} placing={tool === 'comment'} busy={loading} disabled={draft.length > 0 || !!calloutDraft}
            canSubmit={!!state.commentChanges?.length} author={commentAuthor} onSelect={selectComment}
            onClose={toggleComments} onDraft={startComment} onSave={saveComment} onSubmit={() => void submitComments()}
            onAddToPage={() => startComment({ kind: 'add', page, point: { x: Math.min(24, info.width / 2), y: Math.min(24, info.height / 2) } })}
            onPlace={() => switchTool(tool === 'comment' ? 'select' : 'comment')}/> : <div className="inspector-body">
            <section className="inspector-section" aria-labelledby="inspector-tool-heading">
              <h2 id="inspector-tool-heading"><span className="inspector-kicker">Tool</span>{toolName}</h2>
              <p className="inspector-hint">{instruction}</p>
              {toolOptions}
            </section>
            <section className="inspector-section" aria-labelledby="inspector-selection-heading">
              <h2 id="inspector-selection-heading"><span className="inspector-kicker">Selected</span>{selectionName}</h2>
              {chosen ? <div className="room-properties" key={chosen.id}><label htmlFor="room-name">Room name</label><RoomNameInput name={chosen.name} onSave={name => updateOverlay({ name })}/>
            <label htmlFor="room-category">Category</label><select id="room-category" value={chosen.categoryId} onChange={e => updateOverlay({ categoryId: e.target.value })}>{state.categories.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
            <div className="room-copy-actions"><button className="secondary-button" onClick={() => copyOverlay(chosen, chosen.page)} title="Duplicate room (⌘/Ctrl D)"><Copy size={12}/> Duplicate</button>
              {pages.length > 1 && <select aria-label="Copy room to page" value="" onChange={e => { if (e.target.value) copyOverlay(chosen, Number(e.target.value)); }}>
                <option value="">Copy to page…</option>
                {pages.map((_, i) => i !== chosen.page && <option key={i} value={i}>Page {i + 1}</option>)}
              </select>}</div>
            <div className="room-properties-footer"><span>{chosen.vertices.length} points · Closed{pageScale ? ` · ${formatArea(polygonArea(flatten(chosen.vertices)) * pageScale.metresPerPoint ** 2)}` : ''}</span><button className="text-danger" onClick={() => removeOverlay(chosen.id)}><Trash2 size={12}/> Delete room</button></div>
          </div>
              : chosenPoint ? <PointProperties key={chosenPoint.id} point={chosenPoint} types={pointTypes} symbols={state.symbols} onChange={update => updatePoint(chosenPoint.id, update)} onDelete={() => removePoint(chosenPoint.id)}/>
              : chosenRoute ? <div className="room-properties point-properties" key={chosenRoute.id}>
            <label htmlFor="route-type">Route type</label>
            <select id="route-type" value={chosenRoute.typeId} onChange={e => updateRoute(chosenRoute.id, { typeId: e.target.value })}>{routeTypes.map(type => <option key={type.id} value={type.id}>{type.label}</option>)}</select>
            <label htmlFor="route-notes">Notes</label>
            <BlurInput id="route-notes" label="Route notes" value={chosenRoute.notes ?? ''} maxLength={ROUTE_LIMITS.notes} multiline placeholder="e.g. 100 × 50 mm, above ceiling" onSave={notes => updateRoute(chosenRoute.id, { notes: notes || undefined })}/>
            <div className="room-properties-footer"><span>{pageScale ? `Length ${formatLength(polylineLength(chosenRoute.vertices) * pageScale.metresPerPoint)}` : 'Set the page scale to see its length'}</span><button className="text-danger" onClick={() => removeRoute(chosenRoute.id)}><Trash2 size={12}/> Delete route</button></div>
          </div>
              : chosenCallout ? <div className="room-properties inspector-actions">
              <p className="inspector-note">Drag the box or the arrow tip on the plan to move it. Double-click the box to edit the text.</p>
              <div className="room-properties-footer"><button className="secondary-button" disabled={!!commentDraft || !!calloutDraft} onClick={() => editCallout(chosenCallout)}><Pencil size={13}/> Edit callout</button><button className="text-danger" aria-label="Delete callout" onClick={removeCallout}><Trash2 size={12}/> Delete callout</button></div>
            </div>
              : chosenCloud ? <div className="room-properties">
              <label htmlFor="cloud-revision">Revision tag</label>
              <BlurInput key={chosenCloud.id} id="cloud-revision" label="Revision tag" value={chosenCloud.revision ?? ''} maxLength={CLOUD_LIMITS.revision} placeholder="e.g. B"
                onSave={revision => updateCloud(chosenCloud.id, { revision: revision.trim() || undefined })}/>
              <p className="inspector-note">New clouds take the revision from <button type="button" className="text-button inline-link" onClick={() => setProjectOpen(true)}>Project details</button>.</p>
              <div className="room-properties-footer"><span/><button className="text-danger" aria-label="Delete revision cloud" onClick={() => removeCloud(chosenCloud.id)}><Trash2 size={12}/> Delete cloud</button></div>
            </div>
              : <p className="inspector-empty">Choose Select (V), then click a room, point, route, callout or cloud on the plan to see and change its details here.</p>}
            </section>
          </div>}
        </aside>
        </div>
        <footer className="workspace-status"><div><span className={`status-dot ${draft.length ? 'is-drawing' : ''}`}/><span>{instruction}</span></div><span className="page-dimensions">{info ? `${(info.width / 72 * 25.4).toFixed(1)} × ${(info.height / 72 * 25.4).toFixed(1)} mm` : ''}<span>Original scale</span></span></footer>
      </main>
    </div>
    {error && <div className="message error-message" role="alert"><span>{error}</span><IconButton label="Dismiss error" onClick={() => setError(null)}><X size={16}/></IconButton></div>}
    {notice && !error && !calloutDraft && <div className="message notice-message" role="status"><Check size={16}/><span>{notice}</span>{notice === undoNotice && <button type="button" className="text-button notice-undo" aria-label="Undo delete" onClick={() => { undo(); setNotice(null); }}>Undo</button>}<IconButton label="Dismiss notification" onClick={() => setNotice(null)}><X size={14}/></IconButton></div>}
    {dropping && <div className="drop-overlay" onDragLeave={() => setDropping(false)}><Upload size={36}/><h2>Drop your plan here.</h2><p>PDF, saved PlanMark AV project, or text DXF</p></div>}
    <Suspense fallback={null}>
      {dxf && <DxfCommentsDialog {...dxf} onClose={() => setDxf(null)}/>}
    {helpOpen && <HelpDialog onClose={() => setHelpOpen(false)}/>}
    {projectOpen && <ProjectDialog onClose={() => setProjectOpen(false)}><ProjectFields inline info={state.projectInfo ?? {}} defaultTitle={legendTitle} onChange={update => commit({ ...state, projectInfo: { ...state.projectInfo, ...update } })}/></ProjectDialog>}
    {symbolsOpen && <SymbolLibraryDialog state={state} onAdd={addSymbol} onRemoveType={removePointType} onClose={() => setSymbolsOpen(false)}/>}
    {scheduleOpen && <ScheduleDialog state={state} filename={filename} onInclude={include => commit({ ...state, scheduleInPdf: include })} onClose={() => setScheduleOpen(false)} onDone={message => { setScheduleOpen(false); setNotice(message); }}/>}
    {dwgOpen && <DwgExportDialog state={state} pages={pages} page={page} filename={filename} onClose={() => setDwgOpen(false)} onDone={message => { setDwgOpen(false); setNotice(message); }}/>}
    </Suspense>
  </div>;
}

/** The other exports, grouped under one menu beside Export PDF. */
function ExportMenu({ disabled, onCad, onSchedule }: { disabled: boolean; onCad: () => void; onSchedule: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', close);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close); };
  }, [open]);
  const choose = (action: () => void) => { setOpen(false); action(); };
  return <div className="export-menu" ref={ref}>
    <button type="button" className="primary-button export-more" aria-label="More export options" title="More export options" aria-haspopup="menu" aria-expanded={open} disabled={disabled} onClick={() => setOpen(!open)}><ChevronDown size={16}/></button>
    {open && <div className="export-menu-list" role="menu">
      <button type="button" role="menuitem" onClick={() => choose(onCad)}><DraftingCompass size={15}/><span>Export for CAD (DXF)<small>Rooms, points and routes on layers</small></span></button>
      <button type="button" role="menuitem" onClick={() => choose(onSchedule)}><ListChecks size={15}/><span>Schedule and counts (CSV)<small>Every point and route, by room</small></span></button>
    </div>}
  </div>;
}

/** Text that saves when the field loses focus or Enter is pressed. */
function BlurInput({ id, label, value, maxLength, placeholder, multiline = false, onSave }: { id: string; label: string; value: string; maxLength: number; placeholder?: string; multiline?: boolean; onSave: (value: string) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const save = () => { const next = draft.trim(); if (next !== value) onSave(next); };
  const props = { id, 'aria-label': label, value: draft, maxLength, placeholder, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(e.target.value), onBlur: save };
  return multiline ? <textarea {...props} rows={2}/> : <input {...props} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}/>;
}

function PointProperties({ point, types, symbols, onChange, onDelete }: { point: PlacedPoint; types: ReturnType<typeof pointTypesOf>; symbols?: Record<string, SymbolDef>; onChange: (update: Partial<PlacedPoint>) => void; onDelete: () => void }) {
  const type = types.find(t => t.id === point.typeId);
  const symbol = type?.symbolId ? symbols?.[type.symbolId] : undefined;
  const setAttribute = (key: keyof SymbolAttributes, value: string) => {
    const next = { ...point.attributes, [key]: value || undefined };
    for (const k of ATTRIBUTE_KEYS) if (!next[k]) delete next[k];
    onChange({ attributes: Object.keys(next).length ? next : undefined });
  };
  const [quantity, setQuantity] = useState(String(point.quantity));
  useEffect(() => setQuantity(String(point.quantity)), [point.quantity]);
  const saveQuantity = () => {
    const value = Math.round(Number(quantity));
    if (Number.isFinite(value) && value >= 1 && value <= POINT_LIMITS.quantity) { if (value !== point.quantity) onChange({ quantity: value }); }
    else setQuantity(String(point.quantity));
  };
  return <div className="room-properties point-properties">
    <label htmlFor="point-type">Point type</label>
    <select id="point-type" value={point.typeId} onChange={e => onChange({ typeId: e.target.value })}>{types.map(type => <option key={type.id} value={type.id}>{type.code} · {type.label}</option>)}</select>
    <label htmlFor="point-quantity">Quantity</label>
    <input id="point-quantity" type="number" min={1} max={POINT_LIMITS.quantity} step={1} value={quantity} onChange={e => setQuantity(e.target.value)} onBlur={saveQuantity} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}/>
    {symbol && <>
      <div className="symbol-placement">
        <label>Rotation
          <select aria-label="Symbol rotation" value={String(point.rotation ?? 0)} onChange={e => onChange({ rotation: Number(e.target.value) || undefined })}>
            {[0, 45, 90, 135, 180, 225, 270, 315].map(angle => <option key={angle} value={angle}>{angle}°</option>)}
            {point.rotation !== undefined && point.rotation % 45 !== 0 && <option value={point.rotation}>{point.rotation}°</option>}
          </select>
        </label>
        <label>Size
          <select aria-label="Symbol size" value={String(point.size ?? 1)} onChange={e => onChange({ size: Number(e.target.value) === 1 ? undefined : Number(e.target.value) })}>
            {[0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4].map(size => <option key={size} value={size}>{size === 1 ? 'Standard' : `${size * 100}%`}</option>)}
            {point.size !== undefined && ![0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4].includes(point.size) && <option value={point.size}>{Math.round(point.size * 100)}%</option>}
          </select>
        </label>
      </div>
      <fieldset className="symbol-attributes"><legend>Symbol text</legend>
        {([['mount', 'Mounting', 'e.g. W300'], ['tech', 'Technology', 'e.g. C'], ['tech2', 'Second technology', 'e.g. WLS'], ['ref', 'Schedule ref.', 'e.g. A3']] as const).map(([key, label, placeholder]) =>
          <label key={key}>{label}<BlurInput id={`point-${key}`} label={`Symbol ${label.toLowerCase()}`} value={point.attributes?.[key] ?? ''} maxLength={POINT_LIMITS.attribute} placeholder={placeholder} onSave={value => setAttribute(key, value)}/></label>)}
      </fieldset>
      {symbol.attributes?.length ? <details className="symbol-abbreviations"><summary>Abbreviations for this symbol</summary><ul>{symbol.attributes.map(a => <li key={a}>{a}</li>)}</ul></details> : null}
    </>}
    <label htmlFor="point-height">Mounting height</label>
    <BlurInput id="point-height" label="Mounting height" value={point.mountingHeight ?? ''} maxLength={POINT_LIMITS.mountingHeight} placeholder="e.g. 450 mm AFF" onSave={mountingHeight => onChange({ mountingHeight: mountingHeight || undefined })}/>
    <label htmlFor="point-notes">Notes</label>
    <BlurInput id="point-notes" label="Point notes" value={point.notes ?? ''} maxLength={POINT_LIMITS.notes} multiline placeholder="e.g. 2 × Cat6A, 1 × twin 13A" onSave={notes => onChange({ notes: notes || undefined })}/>
    <div className="room-properties-footer"><span>Saved in the project and listed in the legend count</span><button className="text-danger" onClick={onDelete}><Trash2 size={12}/> Delete point</button></div>
  </div>;
}

/** A "1:" field for a drawing scale such as 1:100, applied with Enter or the Set button. */
function ScaleRatioInput({ onApply }: { onApply: (ratio: number) => void }) {
  const [value, setValue] = useState('');
  const ratio = Number(value);
  const valid = Number.isFinite(ratio) && ratio >= 1 && ratio <= 100000;
  return <form className="scale-ratio" onSubmit={e => { e.preventDefault(); if (valid) { onApply(ratio); setValue(''); } }}>
    <span aria-hidden="true">1:</span><input aria-label="Drawing scale, 1 to" inputMode="decimal" value={value} placeholder="100" onChange={e => setValue(e.target.value.trim())}/>
    <button className="secondary-button" disabled={!valid}>Set</button>
  </form>;
}

/** Where the step-by-step guides live. Set VITE_USER_GUIDE_URL at build time to point at another copy, for example on a private host. */
const USER_GUIDE_URL = import.meta.env.VITE_USER_GUIDE_URL || 'https://github.com/lewb-ox/pdf-overlayer/blob/main/docs/user-guide/README.md';

function RoomNameInput({ name, onSave }: { name: string; onSave: (name: string) => void }) {
  const [value, setValue] = useState(name);
  useEffect(() => setValue(name), [name]);
  return <input id="room-name" aria-label="Room name" value={value} maxLength={100}
    onChange={e => setValue(e.target.value)}
    onBlur={() => { const next = value.trim() || name; setValue(next); if (next !== name) onSave(next); }}
    onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}/>
}

function ProjectDialog({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} className="help-dialog project-dialog" onCancel={onClose} onClick={e => { if (e.target === e.currentTarget) onClose(); }} aria-labelledby="project-title">
    <div className="help-heading"><h2 id="project-title">Project details</h2><IconButton label="Close project details" onClick={onClose}><X size={18}/></IconButton></div>
    <p>The legend title and the issue details printed on every page. Revision clouds take their tag from Revision.</p>
    {children}
    <div className="help-footer"><span/><button className="primary-button" onClick={onClose}>Done <Check size={15}/></button></div>
  </dialog>;
}

function HelpDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} className="help-dialog" onCancel={onClose} onClick={e => { if (e.target === e.currentTarget) onClose(); }} aria-labelledby="help-title"><div className="help-heading"><h2 id="help-title">How to mark up a plan</h2><IconButton label="Close help" onClick={onClose}><X size={18}/></IconButton></div><p>Choose a colour category, then trace the room directly on your PDF.</p><dl><dt><VectorSquare size={17}/> Straight edges <kbd>S</kbd></dt><dd>Click each corner. Click your first point, or press Enter, to close the shape. You need at least three points.</dd><dt><Spline size={17}/> Curved edges <kbd>C</kbd></dt><dd>Click the curve endpoint, then click to place its bend. Switch between straight and curved tools while tracing. To curve the closing edge, click the first point and then its bend.</dd><dt><MousePointer2 size={17}/> Adjust a room <kbd>V</kbd></dt><dd>Select an overlay. Drag white points to move corners and gold handles to adjust curves. Change its name and category in the Inspector on the right.</dd><dt><Shapes size={17}/> Place points and symbols <kbd>P</kbd></dt><dd>Choose Point, then pick a type in the Inspector, or add your own. For drawing symbols, choose Symbol library under Points; your organisation's pack may load by itself. Add a symbol, then click the plan to place it. Change its colour in the Points list, and select it to set rotation, size and symbol text.</dd><dt><RouteIcon size={17}/> Draw a route <kbd>R</kbd></dt><dd>Choose a route type under Routes, click along the run, then press Enter or click the last point again to finish.</dd><dt><Ruler size={17}/> Set the page scale <kbd>M</kbd></dt><dd>Choose Scale not set above the plan, or press M, and click both ends of a known distance, or type the drawing scale. Rooms then show their area and routes their length.</dd><dt><CloudIcon size={17}/> Mark a revision <kbd>K</kbd></dt><dd>Click two opposite corners of the changed area. Select the cloud to set its revision tag.</dd><dt><MessageSquarePlus size={17}/> Add a callout <kbd>T</kbd></dt><dd>Click the arrow target, then click where the note box should go. Select the callout to drag its box or arrow tip, or double-click the box to edit.</dd><dt><MessageSquare size={17}/> Which note does the contractor see?</dt><dd>Callouts print on the plan. Notes on a point or route appear in the schedule. Comments are PDF review comments for colleagues: Download PDF with comments gives a copy with the comments only, without your mark-up.</dd><dt><Hand size={17}/> Move around <kbd>H</kbd></dt><dd>Drag to pan. Use the zoom buttons for detail and Fit page to see the whole drawing. Drag the legend to a clear area of the plan.</dd><dt><Save size={17}/> Keep your work <kbd>⌘/Ctrl S</kbd></dt><dd>Save an editable project to continue later, including the source PDF. Choose Open and select the saved .overlayer.json file to restore the plan and all your edits. Export PDF creates a finished copy with all visible overlays, legends and callouts. Hidden rooms are excluded.</dd><dt><ArrowDownToLine size={17}/> Preserve scale</dt><dd>Export keeps the source pages at their original dimensions. Print at Actual size / 100%, rather than Fit, to preserve the drawing scale.</dd></dl><div className="help-shortcuts"><span><kbd>⌘/Ctrl Z</kbd> Undo</span><span><kbd>⌘/Ctrl ⇧ Z</kbd> Redo</span><span><kbd>Backspace</kbd> Undo point</span><span><kbd>Esc</kbd> Cancel shape</span><span><kbd>B</kbd> Rectangle room</span><span><kbd>?</kbd> This help</span></div><div className="help-footer"><a className="help-guide-link" href={USER_GUIDE_URL} target="_blank" rel="noreferrer"><BookOpen size={15}/> Step-by-step user guide</a><span className="app-version">Version {__APP_VERSION__}</span><button className="primary-button" onClick={onClose}>Got it <Check size={15}/></button></div></dialog>;
}

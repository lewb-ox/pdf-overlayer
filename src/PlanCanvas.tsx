import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Layers, LoaderCircle, MessageSquare, Move, Upload } from 'lucide-react';
import { getLegend, legendLayout, moveVertex, pageCategories, pathData, roomNumbers, roomMarkerPosition, type Callout, type EditorState, type PageInfo, type Point, type Tool, type Vertex } from './model';
import { CALLOUT_INK, calloutLayout } from './callouts';
import { renderScale } from './limits';
import { zoomLevel } from './zoom';
import { constrainAngle, rectangleCorners, snapToRooms, type Snapped } from './snap';
import { LegendGraphic, NumberBadge, PointBadge, SymbolGraphic } from './LegendGraphic';
import { DEFAULT_ROUTE_TYPES, ROUTE_WIDTH } from './routes';
import { HATCH_WIDTH, hatchPath, hatchSegments, patternFor } from './patterns';
import { flatten } from './schedule';
import { CLOUD_COLOR, CLOUD_WIDTH, cloudOutline, cloudTag } from './clouds';
import { DEFAULT_POINT_TYPES, pointAttributes, pointBadgeLayout, pointBadgeText, type PlacedPoint } from './points';
import type { PdfComment } from './pdfComments';

interface Props {
  pdf: PDFDocumentProxy | null;
  info?: PageInfo;
  page: number;
  state: EditorState;
  tool: Tool;
  zoom: number | null;
  onScale: (scale: number) => void;
  /** Called with a new zoom level when the user zooms with Ctrl/Cmd + scroll or a trackpad pinch. */
  onZoom?: (scale: number) => void;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onCommit: (value: EditorState) => void;
  draft: Vertex[];
  pending: Point | null;
  closingCurve: boolean;
  color: string;
  opacity: number;
  legendTitle: string;
  onPoint: (point: Point, close: boolean) => void;
  comments?: PdfComment[];
  selectedComment: string | null;
  onCommentSelect: (comment: PdfComment) => void;
  onCommentPoint: (point: Point) => void;
  calloutTarget: Point | null;
  calloutDraft: Callout | null;
  selectedCallout: string | null;
  onCalloutPoint: (point: Point) => void;
  onCalloutSelect: (id: string) => void;
  onCalloutEdit: (note: Callout) => void;
  onCalloutMove: (note: Callout) => void;
  selectedPoint: string | null;
  selectedRoute: string | null;
  onRouteSelect: (id: string) => void;
  selectedCloud: string | null;
  onCloudSelect: (id: string) => void;
  onPointPlace: (position: Point) => void;
  onPointSelect: (id: string) => void;
  onPointMove: (id: string, position: Point) => void;
  onOpen: () => void;
  onError: (message: string) => void;
  /** Told whether the legend, where it now sits, covers drawing lines or markup on this page. */
  onLegendOverlap?: (covers: boolean) => void;
}

type Drag = { type: 'vertex' | 'control'; id: string; index: number; vertices: Vertex[] }
  | { type: 'label'; id: string; start: Point; point: Point }
  | { type: 'legend'; start: Point; x: number; y: number }
  | { type: 'callout'; note: Callout; part: 'box' | 'target'; start: Point; origin: Point }
  | { type: 'pan'; x: number; y: number; left: number; top: number }
  | { type: 'point'; id: string; start: Point; origin: Point };

export function PlanCanvas(props: Props) {
  const { pdf, info, page, state, tool, zoom, selected, draft, pending, closingCurve, color, opacity } = props;
  const scrollRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const activeMarker = useRef<HTMLButtonElement>(null);
  const [bounds, setBounds] = useState({ width: 900, height: 700 });
  const [rendering, setRendering] = useState(false);
  const [pointer, setPointer] = useState<Point | null>(null);
  const drag = useRef<Drag | null>(null);
  const [preview, setPreview] = useState<{ id: string; vertices: Vertex[] } | null>(null);
  const [legendPreview, setLegendPreview] = useState<Point | null>(null);
  const [labelPreview, setLabelPreview] = useState<{ id: string; point: Point } | null>(null);
  const [calloutPreview, setCalloutPreview] = useState<Callout | null>(null);
  const [pointPreview, setPointPreview] = useState<{ id: string; position: Point } | null>(null);
  const [fontsReady, setFontsReady] = useState(false);
  const didDrag = useRef(false);
  const drawing = tool === 'line' || tool === 'curve' || tool === 'rect' || tool === 'cloud' || tool === 'route' || tool === 'scale';
  const openLine = tool === 'route' || tool === 'scale';
  const [snapMark, setSnapMark] = useState<Snapped | null>(null);
  /**
   * Snaps a drawing or dragged point to other rooms' corners and straight edges on this page.
   * Shift keeps a drawn line at 45-degree steps from the previous point; Alt turns snapping off.
   */
  const snapped = (e: { clientX: number; clientY: number; shiftKey: boolean; altKey: boolean }, exclude?: string, from?: Point): Snapped => {
    const p = position(e);
    if (e.altKey) return { point: p };
    if (e.shiftKey && from) return { point: clampToPage(constrainAngle(from, p)), kind: 'angle' };
    const rooms = state.overlays.filter(o => o.page === page && !o.hidden && o.id !== exclude);
    return snapToRooms(p, rooms, scale, exclude ? [] : draft.slice(1));
  };
  const clampToPage = (p: Point) => ({ x: Math.max(0, Math.min(info!.width, p.x)), y: Math.max(0, Math.min(info!.height, p.y)) });
  const fit = info ? Math.max(0.05, Math.min((bounds.width - 84) / info.width, (bounds.height - 84) / info.height)) : 1;
  const scale = zoom ?? fit;
  const onScaleRef = useRef(props.onScale); onScaleRef.current = props.onScale;

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setBounds({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => { onScaleRef.current(scale); }, [scale]);
  // Ctrl/Cmd + wheel and trackpad pinch (which browsers report as a wheel event with ctrlKey)
  // zoom around the pointer. A plain wheel still scrolls the plan.
  const scaleRef = useRef(scale); scaleRef.current = scale;
  const onZoomRef = useRef(props.onZoom); onZoomRef.current = props.onZoom;
  const zoomAnchor = useRef<{ point: Point; clientX: number; clientY: number } | null>(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey) || !onZoomRef.current || !svgRef.current) return;
      e.preventDefault();
      const current = scaleRef.current;
      // Line and page delta modes report much smaller numbers than pixel mode.
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
      const next = zoomLevel(current, delta);
      if (next === current) return;
      const box = svgRef.current.getBoundingClientRect();
      zoomAnchor.current = { point: { x: (e.clientX - box.left) / current, y: (e.clientY - box.top) / current }, clientX: e.clientX, clientY: e.clientY };
      onZoomRef.current(next);
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);
  useLayoutEffect(() => {
    const anchor = zoomAnchor.current;
    const el = scrollRef.current;
    if (!anchor || !el || !svgRef.current) return;
    zoomAnchor.current = null;
    const box = svgRef.current.getBoundingClientRect();
    el.scrollLeft += box.left + anchor.point.x * scale - anchor.clientX;
    el.scrollTop += box.top + anchor.point.y * scale - anchor.clientY;
  }, [scale]);
  useEffect(() => { activeMarker.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [page, props.selectedComment]);
  useEffect(() => { setPreview(null); setLegendPreview(null); setLabelPreview(null); setCalloutPreview(null); setPointPreview(null); drag.current = null; }, [page, pdf, tool, state]);
  useEffect(() => { let active = true; void document.fonts.ready.then(() => { if (active) setFontsReady(true); }); return () => { active = false; }; }, []);

  useEffect(() => {
    if (!pdf || !info || !canvasRef.current) return;
    let cancelled = false;
    let task: ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['render']> | undefined;
    setRendering(true);
    // Render offscreen so a cancelled task never clears the current page.
    const buffer = document.createElement('canvas');
    (async () => {
      const pdfPage = await pdf.getPage(page + 1);
      if (cancelled) return;
      const viewport = pdfPage.getViewport({ scale: renderScale(info.width, info.height, scale, window.devicePixelRatio) });
      buffer.width = Math.ceil(viewport.width); buffer.height = Math.ceil(viewport.height);
      task = pdfPage.render({ canvas: buffer, viewport });
      await task.promise;
      if (cancelled || !canvasRef.current) return;
      const canvas = canvasRef.current;
      canvas.width = buffer.width; canvas.height = buffer.height;
      canvas.getContext('2d')!.drawImage(buffer, 0, 0);
      setRendering(false);
    })().catch(error => {
      if (!cancelled) { setRendering(false); props.onError(`Could not render this page: ${error instanceof Error ? error.message : 'Try another PDF.'}`); }
    });
    return () => { cancelled = true; task?.cancel(); };
  // Rendering callbacks do not determine the PDF raster.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdf, page, info, scale]);

  const position = (e: { clientX: number; clientY: number }): Point => {
    const box = svgRef.current!.getBoundingClientRect();
    return { x: Math.max(0, Math.min(info!.width, (e.clientX - box.left) / scale)), y: Math.max(0, Math.min(info!.height, (e.clientY - box.top) / scale)) };
  };
  const beginDrag = (e: ReactPointerEvent, value: Drag, capture = svgRef.current as Element | null) => {
    e.preventDefault(); e.stopPropagation();
    drag.current = value; didDrag.current = false;
    capture?.setPointerCapture(e.pointerId);
  };
  const movedCallout = (d: Extract<Drag, { type: 'callout' }>, point: Point) => ({
    ...d.note, [d.part]: {
      x: Math.max(0, Math.min(info!.width, d.origin.x + point.x - d.start.x)),
      y: Math.max(0, Math.min(info!.height, d.origin.y + point.y - d.start.y)),
    },
  });
  const onMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d && !drawing && !props.calloutTarget) return;
    let p = position(e);
    if (drawing && !d) {
      const result = snapped(e, undefined, tool === 'rect' ? undefined : pending ?? draft.at(-1));
      p = result.point; setSnapMark(result.kind ? result : null);
    }
    if (drawing || props.calloutTarget) setPointer(p);
    if (!d) return;
    if (d.type === 'callout') {
      if (!didDrag.current && Math.hypot(p.x - d.start.x, p.y - d.start.y) * scale < 3) return;
      didDrag.current = true;
      setCalloutPreview(movedCallout(d, p));
      return;
    }
    didDrag.current = true;
    if (d.type === 'point') {
      setPointPreview({ id: d.id, position: clampToPage({ x: d.origin.x + p.x - d.start.x, y: d.origin.y + p.y - d.start.y }) });
      return;
    }
    if (d.type === 'pan') {
      scrollRef.current!.scrollLeft = d.left - (e.clientX - d.x);
      scrollRef.current!.scrollTop = d.top - (e.clientY - d.y);
    } else if (d.type === 'legend') {
      const layout = legendLayout(info!, state, page, props.legendTitle);
      setLegendPreview({ x: Math.max(0, Math.min(info!.width - layout.width, d.x + p.x - d.start.x)), y: Math.max(0, Math.min(info!.height - layout.height, d.y + p.y - d.start.y)) });
    } else if (d.type === 'label') {
      setLabelPreview({ id: d.id, point: { x: Math.max(9, Math.min(info!.width - 9, d.point.x + p.x - d.start.x)), y: Math.max(9, Math.min(info!.height - 9, d.point.y + p.y - d.start.y)) } });
    } else {
      let target = p;
      if (d.type === 'vertex') {
        const neighbour = d.vertices[(d.index - 1 + d.vertices.length) % d.vertices.length];
        const result = snapped(e, d.id, neighbour);
        target = result.point; setSnapMark(result.kind ? result : null);
      }
      const vertices = d.type === 'vertex' ? moveVertex(d.vertices, d.index, target) : d.vertices.map((v, i) => i === d.index ? { ...v, control: p } : v);
      setPreview({ id: d.id, vertices });
    }
  };
  const endDrag = (e: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d) return;
    if (d.type === 'callout' && didDrag.current) props.onCalloutMove(movedCallout(d, position(e)));
    if (pointPreview) props.onPointMove(pointPreview.id, pointPreview.position);
    if (preview) props.onCommit({ ...state, overlays: state.overlays.map(o => o.id === preview.id ? { ...o, vertices: preview.vertices } : o) });
    if (legendPreview && info) props.onCommit({ ...state, legends: { ...state.legends, [page]: { ...getLegend(state, page, info, props.legendTitle), ...legendPreview } } });
    if (labelPreview) props.onCommit({ ...state, overlays: state.overlays.map(o => o.id === labelPreview.id ? { ...o, labelPosition: labelPreview.point } : o) });
    drag.current = null; setPreview(null); setLegendPreview(null); setLabelPreview(null); setCalloutPreview(null); setSnapMark(null); setPointPreview(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };
  const cancelDrag = () => { setPointPreview(null); drag.current = null; setPreview(null); setLegendPreview(null); setLabelPreview(null); setCalloutPreview(null); didDrag.current = true; };
  const categories = pageCategories(state, page);
  const routeTypes = new Map((state.routeTypes ?? DEFAULT_ROUTE_TYPES).map(type => [type.id, type]));
  const pointTypes = new Map((state.pointTypes ?? DEFAULT_POINT_TYPES).map(type => [type.id, type]));
  const legend = info ? { ...getLegend(state, page, info, props.legendTitle), ...legendPreview } : null;
  const layout = info ? legendLayout(info, state, page, props.legendTitle) : null;
  const legendShown = !!(legend?.visible && layout && (layout.groups.length > 0 || layout.points.length > 0 || layout.routes.length > 0));
  // Check the legend against the rendered drawing and the markup once it settles, so the user can be warned.
  const legendBox = legendShown && !legendPreview ? `${legend!.x},${legend!.y},${layout!.width},${layout!.height}` : '';
  useEffect(() => {
    if (!props.onLegendOverlap) return;
    if (!legendBox || rendering || !info || !canvasRef.current) { props.onLegendOverlap(false); return; }
    const [x, y, width, height] = legendBox.split(',').map(Number);
    props.onLegendOverlap(legendCovers(canvasRef.current, info, { x, y, width, height }, state, page));
  // Only the legend's place, the raster and the markup decide the answer.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [legendBox, rendering, info, page, state.overlays, state.points, state.routes, state.callouts]);
  const numbers = roomNumbers(state.overlays);
  const chosen = state.overlays.find(o => o.id === selected && o.page === page && !o.hidden);
  const chosenVertices = chosen ? (preview?.id === chosen.id ? preview.vertices : chosen.vertices) : [];
  const callouts = useMemo(() => {
    if (!info || !fontsReady) return [];
    return (state.callouts ?? []).filter(note => note.page === page).map(note => ({ note, layout: calloutLayout(note, info) }));
  }, [state.callouts, page, info, fontsReady]);
  const proposedCallout = props.calloutDraft?.text === '' ? props.calloutDraft
    : props.calloutTarget && pointer && tool === 'callout' ? { target: props.calloutTarget, box: pointer, text: '' } : null;
  const ghost = (tool === 'rect' || tool === 'cloud') && draft.length === 1 && pointer ? rectangleCorners(draft[0], pointer) : [...draft];
  if (tool === 'rect' || tool === 'cloud') { /* the rectangle above is already complete */ }
  else if (pending && pointer) {
    if (closingCurve) { if (ghost.length) ghost[0] = { ...ghost[0], control: pointer }; }
    else ghost.push({ ...pending, control: pointer });
  } else if (pointer && draft.length) ghost.push(pointer);

  return <div className={`canvas-scroll tool-${tool}`} ref={scrollRef} aria-label="PDF plan workspace">
    {!info ? <div className="empty-workspace"><Layers size={34}/><h2>Your plan, clearly marked.</h2><p>Open a PDF to start marking up, or a saved project to continue editing.</p><button className="primary-button" onClick={props.onOpen}><Upload size={16}/> Open your plan</button></div> :
      <div className="paper-stage" style={{ width: Math.max(bounds.width, info.width * scale + 84), height: Math.max(bounds.height, info.height * scale + 84) }}>
        <div className="paper" style={{ width: info.width * scale, height: info.height * scale }}>
          <canvas ref={canvasRef} aria-label={`Original PDF, page ${page + 1}`} />
          <svg ref={svgRef} viewBox={`0 0 ${info.width} ${info.height}`} className="overlay-surface" aria-label="Draw and edit room overlays"
            onPointerMove={onMove} onPointerUp={endDrag} onPointerCancel={cancelDrag} onPointerLeave={() => { if (!drag.current) { setPointer(null); setSnapMark(null); } }}
            onPointerDown={e => {
              if (tool === 'hand' || e.button === 1) beginDrag(e, { type: 'pan', x: e.clientX, y: e.clientY, left: scrollRef.current!.scrollLeft, top: scrollRef.current!.scrollTop });
            }}
            onClick={e => {
              if (didDrag.current) { didDrag.current = false; return; }
              if (e.button !== 0 || props.calloutDraft) return;
              if (drawing) {
                const p = snapped(e, undefined, tool === 'rect' ? undefined : pending ?? draft.at(-1)).point;
                const close = !openLine && draft.length >= 3 && Math.hypot(p.x - draft[0].x, p.y - draft[0].y) * scale <= 13;
                props.onPoint(p, close);
              } else if (tool === 'comment') props.onCommentPoint(position(e));
              else if (tool === 'callout') props.onCalloutPoint(position(e));
              else if (tool === 'point') props.onPointPlace(position(e));
              else if (tool === 'select') props.onSelect(null);
            }}>
            {state.overlays.filter(o => o.page === page && !o.hidden).map(overlay => {
              const category = state.categories.find(c => c.id === overlay.categoryId)!;
              return <path key={overlay.id} data-overlay-id={overlay.id} d={pathData(preview?.id === overlay.id ? preview.vertices : overlay.vertices)}
                fill={category.color} fillOpacity={category.opacity} stroke={selected === overlay.id ? '#245D4F' : category.color}
                strokeOpacity={selected === overlay.id ? 1 : Math.min(1, category.opacity + 0.25)} strokeWidth={(selected === overlay.id ? 1.7 : 0.7) / scale}
                fillRule="nonzero" style={{ mixBlendMode: 'multiply', cursor: tool === 'select' ? 'pointer' : undefined }}
                onClick={e => { if (tool === 'select' && !didDrag.current && !props.calloutDraft) { e.stopPropagation(); props.onSelect(overlay.id); } }}>
                <title>{overlay.name} — {category.label}</title>
              </path>;
            })}
            {state.patterns && state.overlays.filter(o => o.page === page && !o.hidden).map(overlay => {
              const { pattern, spacing } = patternFor(state.categories, overlay.categoryId);
              const color = state.categories.find(c => c.id === overlay.categoryId)?.color;
              return color && <path key={`hatch-${overlay.id}`} className="room-hatch" d={hatchPath(hatchSegments(flatten(preview?.id === overlay.id ? preview.vertices : overlay.vertices), pattern, spacing))}
                stroke={color} strokeWidth={HATCH_WIDTH} fill="none" pointerEvents="none"/>;
            })}
            {state.overlays.filter(o => o.page === page && !o.hidden).map(overlay => {
              const point = labelPreview?.id === overlay.id ? labelPreview.point : overlay.labelPosition ?? roomMarkerPosition(preview?.id === overlay.id ? preview.vertices : overlay.vertices);
              const category = state.categories.find(c => c.id === overlay.categoryId)!;
              return <g key={`number-${overlay.id}`} data-room-number={numbers.get(overlay.id)} className="room-number-marker" style={{ pointerEvents: tool === 'select' && !props.calloutDraft ? 'auto' : 'none' }}
                onClick={e => { e.stopPropagation(); if (!didDrag.current) props.onSelect(overlay.id); didDrag.current = false; }}
                onPointerDown={e => { props.onSelect(overlay.id); beginDrag(e, { type: 'label', id: overlay.id, point, start: position(e) }); }}>
                <NumberBadge x={point.x} y={point.y} radius={8.5} number={numbers.get(overlay.id)!} color={category.color}/>
                <title>{numbers.get(overlay.id)}: {overlay.name}. Drag to move the number.</title>
              </g>;
            })}
            {(state.routes ?? []).filter(r => r.page === page).map(route => {
              const type = routeTypes.get(route.typeId);
              if (!type) return null;
              const interactive = tool === 'select' && !props.calloutDraft;
              const d = pathData(route.vertices, false);
              return <g key={route.id} data-route-id={route.id} style={{ pointerEvents: interactive ? 'auto' : 'none', cursor: interactive ? 'pointer' : undefined }}
                onClick={e => { if (!interactive) return; e.stopPropagation(); props.onRouteSelect(route.id); }}>
                {/* A wide invisible stroke makes thin routes easy to click. */}
                <path d={d} fill="none" stroke="transparent" strokeWidth={Math.max(ROUTE_WIDTH, 10 / scale)}/>
                {props.selectedRoute === route.id && <path d={d} fill="none" stroke="#245D4F" strokeOpacity={0.35} strokeWidth={ROUTE_WIDTH + 5 / scale} strokeLinecap="round" strokeLinejoin="round"/>}
                <path d={d} fill="none" stroke={type.color} strokeWidth={ROUTE_WIDTH} strokeDasharray={type.dash.join(' ') || undefined} strokeLinejoin="round"/>
                <title>{type.label}{route.notes ? ` · ${route.notes}` : ''}</title>
              </g>;
            })}
            {(state.clouds ?? []).filter(c => c.page === page).map(cloud => {
              const d = pathData(cloudOutline(cloud));
              const tag = cloud.revision ? cloudTag(cloud) : null;
              const interactive = tool === 'select' && !props.calloutDraft;
              const selectedNow = props.selectedCloud === cloud.id;
              return <g key={cloud.id} data-cloud-id={cloud.id} style={{ pointerEvents: interactive ? 'auto' : 'none', cursor: interactive ? 'pointer' : undefined }}
                onClick={e => { if (!interactive) return; e.stopPropagation(); props.onCloudSelect(cloud.id); }}>
                <path d={d} fill="none" stroke="transparent" strokeWidth={Math.max(CLOUD_WIDTH, 10 / scale)}/>
                {selectedNow && <path d={d} fill="none" stroke="#245D4F" strokeOpacity={0.35} strokeWidth={CLOUD_WIDTH + 5 / scale} strokeLinejoin="round"/>}
                <path d={d} fill="none" stroke={CLOUD_COLOR} strokeWidth={CLOUD_WIDTH} strokeLinejoin="round"/>
                {tag && <>
                  <path d={pathData(tag.triangle)} fill="white" stroke={CLOUD_COLOR} strokeWidth={CLOUD_WIDTH} strokeLinejoin="round"/>
                  <text x={tag.x} y={tag.baseline} fontFamily="DM Sans, sans-serif" fontSize={tag.size} fontWeight={600} fill={CLOUD_COLOR} textAnchor="middle">{cloud.revision}</text>
                </>}
                <title>Revision cloud{cloud.revision ? ` · revision ${cloud.revision}` : ''}</title>
              </g>;
            })}
            {(state.points ?? []).filter(p => p.page === page).map(point => {
              const type = pointTypes.get(point.typeId);
              if (!type) return null;
              const at = pointPreview?.id === point.id ? pointPreview.position : point.position;
              const label = pointBadgeText(type, point.quantity);
              const box = pointBadgeLayout(label, at, info);
              const symbol = type.symbolId ? state.symbols?.[type.symbolId] : undefined;
              const interactive = (tool === 'select' || tool === 'point') && !props.calloutDraft;
              return <g key={point.id} data-point-id={point.id} className="placed-point" style={{ pointerEvents: interactive ? 'auto' : 'none', cursor: interactive ? 'move' : undefined }}
                onClick={e => { e.stopPropagation(); didDrag.current = false; }}
                onPointerDown={e => { if (!interactive || e.button !== 0) return; props.onPointSelect(point.id); beginDrag(e, { type: 'point', id: point.id, start: position(e), origin: point.position }); }}>
                {symbol ? <SymbolGraphic symbol={symbol} color={type.color} placement={{ position: at, rotation: point.rotation, size: point.size }} attributes={pointAttributes(point)} selected={props.selectedPoint === point.id}/>
                  : <PointBadge text={label} x={at.x} y={at.y} size={box.fontSize} color={type.color} selected={props.selectedPoint === point.id}/>}
                <title>{pointTitle(point, type.label)}</title>
              </g>;
            })}
            {legendShown && <g className="plan-legend" data-testid="plan-legend" transform={`translate(${legend.x} ${legend.y})`}
              pointerEvents={tool === 'comment' || tool === 'callout' || props.calloutDraft ? 'none' : undefined}
              onClick={e => { e.stopPropagation(); didDrag.current = false; }}
              onPointerDown={e => beginDrag(e, { type: 'legend', start: position(e), x: legend.x, y: legend.y })}>
              <LegendGraphic layout={layout} categories={state.categories} patterns={state.patterns}/>
              <title>Drag to move the legend</title>
            </g>}
            {callouts.map(({ note, layout: savedLayout }) => {
              const layout = calloutPreview?.id === note.id ? calloutLayout(calloutPreview, info) : savedLayout;
              const interactive = tool === 'select' && !props.calloutDraft;
              const active = interactive && props.selectedCallout === note.id;
              const startDrag = (event: ReactPointerEvent<SVGElement>, part: 'box' | 'target') => {
                if (!interactive || event.button !== 0) return;
                event.currentTarget.closest('g.plan-callout')?.querySelector<SVGRectElement>('.callout-box')?.focus();
                props.onCalloutSelect(note.id);
                beginDrag(event, { type: 'callout', note, part, start: position(event), origin: part === 'box' ? layout.center : note.target }, event.currentTarget);
              };
              return <g key={note.id} className={interactive ? 'plan-callout' : undefined} data-callout-id={note.id}
                pointerEvents={interactive ? undefined : 'none'} onClick={event => { if (interactive) { event.stopPropagation(); didDrag.current = false; } }}>
                <CalloutGraphic layout={layout} active={active} boxProps={interactive ? {
                  role: 'button', tabIndex: 0, 'aria-label': `Edit callout: ${note.text}`,
                  onPointerDown: event => startDrag(event, 'box'),
                  onDoubleClick: () => props.onCalloutEdit(note),
                  onKeyDown: event => {
                    if (event.key !== 'Enter' && event.key !== ' ') return;
                    event.preventDefault(); event.stopPropagation();
                    props.onCalloutSelect(note.id); props.onCalloutEdit(note);
                  },
                } : undefined}/>
                {active && <circle data-testid="callout-target" className="edit-handle" cx={layout.target.x} cy={layout.target.y} r={5 / scale}
                  fill="white" stroke={CALLOUT_INK} strokeWidth={1.5 / scale} onPointerDown={event => startDrag(event, 'target')}>
                  <title>Drag arrow tip</title>
                </circle>}
              </g>;
            })}
            {proposedCallout && <g pointerEvents="none" opacity={0.8} data-callout-draft=""><CalloutGraphic layout={calloutLayout(proposedCallout, info)} active/></g>}
            {props.calloutTarget && <circle pointerEvents="none" cx={props.calloutTarget.x} cy={props.calloutTarget.y} r={4 / scale} fill={CALLOUT_INK} stroke="white" strokeWidth={1 / scale}/>}
            {chosen && tool === 'select' && chosenVertices.map((v, i) => <g key={i}>
              {v.control && <>
                <path d={`M ${chosenVertices[(i - 1 + chosenVertices.length) % chosenVertices.length].x} ${chosenVertices[(i - 1 + chosenVertices.length) % chosenVertices.length].y} L ${v.control.x} ${v.control.y} L ${v.x} ${v.y}`} stroke="#326C5E" strokeWidth={1 / scale} strokeDasharray={`${4 / scale} ${3 / scale}`} fill="none" pointerEvents="none"/>
                <circle cx={v.control.x} cy={v.control.y} r={5 / scale} fill="#D8B46A" stroke="white" strokeWidth={1.5 / scale} className="edit-handle" aria-label={`Curve handle ${i + 1}`} onClick={e => e.stopPropagation()} onPointerDown={e => beginDrag(e, { type: 'control', id: chosen.id, index: i, vertices: structuredClone(chosenVertices) })}><title>Drag to adjust curve</title></circle>
              </>}
              <circle cx={v.x} cy={v.y} r={5 / scale} fill="white" stroke="#245D4F" strokeWidth={1.7 / scale} className="edit-handle" onClick={e => e.stopPropagation()} onPointerDown={e => beginDrag(e, { type: 'vertex', id: chosen.id, index: i, vertices: structuredClone(chosenVertices) })}><title>Drag vertex {i + 1}</title></circle>
            </g>)}
            {draft.length > 0 && <g pointerEvents="none">
              <path d={pathData(ghost, !openLine && (closingCurve || tool === 'rect'))} fill={openLine ? 'none' : color} fillOpacity={opacity * 0.65} stroke={color} strokeWidth={(openLine ? ROUTE_WIDTH : 1.7 / scale)} strokeDasharray={`${5 / scale} ${3 / scale}`}/>
              {pending && pointer && <path d={`M ${draft[draft.length - 1].x} ${draft[draft.length - 1].y} L ${pointer.x} ${pointer.y} L ${pending.x} ${pending.y}`} fill="none" stroke="#8B794B" strokeWidth={1 / scale} strokeDasharray={`${3 / scale} ${3 / scale}`}/>}
              {draft.map((v, i) => <circle key={i} cx={v.x} cy={v.y} r={(i === 0 ? 6 : 3.5) / scale} fill={i === 0 ? color : 'white'} stroke={i === 0 ? 'white' : color} strokeWidth={1.5 / scale}/>)}
              {pending && <circle cx={pending.x} cy={pending.y} r={4 / scale} fill="white" stroke={color} strokeWidth={1.5 / scale}/>}
            </g>}
            {snapMark && (drawing || drag.current?.type === 'vertex') && <g pointerEvents="none" data-testid="snap-indicator" data-snap={snapMark.kind}>
              {snapMark.kind === 'vertex' ? <rect x={snapMark.point.x - 5 / scale} y={snapMark.point.y - 5 / scale} width={10 / scale} height={10 / scale} fill="none" stroke="#C2410C" strokeWidth={1.5 / scale}/>
                : snapMark.kind === 'edge' ? <path d={`M ${snapMark.point.x - 5 / scale} ${snapMark.point.y - 5 / scale} L ${snapMark.point.x + 5 / scale} ${snapMark.point.y + 5 / scale} M ${snapMark.point.x + 5 / scale} ${snapMark.point.y - 5 / scale} L ${snapMark.point.x - 5 / scale} ${snapMark.point.y + 5 / scale}`} stroke="#C2410C" strokeWidth={1.5 / scale}/>
                : null}
            </g>}
          </svg>
          {tool === 'select' && !props.calloutDraft && props.comments?.filter(comment => comment.page === page && comment.point && !comment.replyTo).map(comment => {
            const point = comment.point!;
            const active = props.selectedComment === comment.id || props.comments?.some(reply => reply.id === props.selectedComment && reply.replyTo === comment.id);
            const markerPosition = (coordinate: number, size: number) => Math.max(13, Math.min(size * scale - 13, coordinate * scale));
            return <button key={comment.id} type="button" ref={active ? activeMarker : undefined} className="comment-pin"
              style={{ left: markerPosition(point.x, info.width), top: markerPosition(point.y, info.height) }}
              aria-label={`Show comment by ${comment.author || 'unknown author'}`} aria-pressed={!!active} onClick={() => props.onCommentSelect(comment)}>
              <MessageSquare size={14}/>
            </button>;
          })}
          {rendering && <span className="rendering-indicator"><LoaderCircle size={13} className="spin"/> Rendering plan</span>}
        </div>
      </div>}
    {tool === 'hand' && <div className="pan-hint"><Move size={13}/> Drag to pan the plan</div>}
  </div>;
}

function pointTitle(point: PlacedPoint, label: string) {
  return [`${label}${point.quantity > 1 ? ` × ${point.quantity}` : ''}`, point.mountingHeight, point.notes].filter(Boolean).join(' · ') + '. Drag to move.';
}

function CalloutGraphic({ layout, active, boxProps }: {
  layout: ReturnType<typeof calloutLayout>;
  active?: boolean;
  boxProps?: React.SVGProps<SVGRectElement>;
}) {
  const { x, y, width, height, stroke, size, start, target, arrow, lines } = layout;
  return <>
    <path d={pathData([start, target], false)} stroke={CALLOUT_INK} strokeWidth={stroke} fill="none" pointerEvents="none"/>
    <path d={pathData(arrow)} fill={CALLOUT_INK} pointerEvents="none"/>
    <rect className="callout-box" x={x} y={y} width={width} height={height} fill="white" stroke={CALLOUT_INK}
      strokeWidth={stroke} strokeDasharray={active ? `${3 * stroke} ${2 * stroke}` : undefined} {...boxProps}/>
    <text fill={CALLOUT_INK} fontFamily="DM Sans, sans-serif" fontSize={size} pointerEvents="none">
      {lines.map((line, index) => <tspan key={index} x={line.x} y={line.y}>{line.text}</tspan>)}
    </text>
  </>;
}

type Box = { x: number; y: number; width: number; height: number };
const inBox = (p: Point, b: Box) => p.x > b.x && p.x < b.x + b.width && p.y > b.y && p.y < b.y + b.height;
/**
 * Whether a legend box covers drawing content: more than 2% dark pixels in the rendered page under it,
 * or any visible room corner, point, route bend or callout inside it.
 */
export function legendCovers(canvas: HTMLCanvasElement, info: PageInfo, box: Box, state: EditorState, page: number): boolean {
  const markup = [
    ...state.overlays.filter(o => o.page === page && !o.hidden).flatMap(o => o.vertices),
    ...(state.points ?? []).filter(p => p.page === page).map(p => p.position),
    ...(state.routes ?? []).filter(r => r.page === page).flatMap(r => r.vertices),
    ...(state.callouts ?? []).filter(c => c.page === page).flatMap(c => [c.target, c.box]),
  ];
  if (markup.some(p => inBox(p, box))) return true;
  const sx = canvas.width / info.width, sy = canvas.height / info.height;
  const left = Math.max(0, Math.floor(box.x * sx)), top = Math.max(0, Math.floor(box.y * sy));
  const w = Math.min(canvas.width - left, Math.ceil(box.width * sx)), h = Math.min(canvas.height - top, Math.ceil(box.height * sy));
  if (w <= 0 || h <= 0) return false;
  let data: Uint8ClampedArray;
  try { data = canvas.getContext('2d')!.getImageData(left, top, w, h).data; } catch { return false; }
  // Sample about 20,000 pixels at most, whatever the zoom.
  const step = Math.max(1, Math.floor(Math.sqrt(w * h / 20000)));
  let dark = 0, total = 0;
  for (let row = 0; row < h; row += step) for (let col = 0; col < w; col += step) {
    const i = (row * w + col) * 4;
    total++;
    if (data[i + 3] > 0 && data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114 < 170) dark++;
  }
  return dark / total > 0.02;
}

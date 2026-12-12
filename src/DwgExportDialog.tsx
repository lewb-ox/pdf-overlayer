import { useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, ChevronDown, X } from 'lucide-react';
import { download } from './files';
import { SHEET_UNITS, dwgOverlays, dwgPages, type SheetUnit } from './dwgExport';
import { DXF_UNITS, overlayDxf, type DxfUnits } from './dxfExport';
import type { EditorState, PageInfo } from './model';

/** Pages with anything a DXF can hold. */
function dxfPages(state: EditorState, count: number) {
  const used = new Set<number>([
    ...state.overlays.filter(o => !o.hidden).map(o => o.page), ...(state.routes ?? []).map(r => r.page), ...(state.points ?? []).map(p => p.page),
    ...(state.callouts ?? []).map(c => c.page), ...(state.clouds ?? []).map(c => c.page),
  ]);
  return [...used].filter(page => page < count).sort((a, b) => a - b);
}

/** CAD export: a DXF of the overlays made in the browser, plus data for the experimental DWG save tool. */
export function DwgExportDialog({ state, pages, page: currentPage, filename, onClose, onDone }: {
  state: EditorState; pages: PageInfo[]; page: number; filename: string; onClose: () => void; onDone: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const used = dwgPages(state);
  const dxfUsed = dxfPages(state, pages.length);
  const [dxfPage, setDxfPage] = useState(dxfUsed.includes(currentPage) ? currentPage : dxfUsed[0] ?? 0);
  const [units, setUnits] = useState<DxfUnits>(state.scales?.[currentPage] ? 'real-mm' : 'sheet-mm');
  const [unit, setUnit] = useState<SheetUnit>('mm');
  const [origin, setOrigin] = useState({ x: '0', y: '0' });
  const [layouts, setLayouts] = useState<Record<number, string>>(() =>
    Object.fromEntries(used.map(page => [page, `Layout${page + 1}`])));
  const [error, setError] = useState('');
  const [dwgError, setDwgError] = useState('');
  useEffect(() => { dialog.current?.showModal(); }, []);
  const name = filename.replace(/\.pdf$/i, '').replace('Example · ', '').replace(/-overlays$/i, '') || 'Plan overlay';
  const readOrigin = () => {
    if (origin.x.trim() === '' || origin.y.trim() === '') throw new Error('Enter numbers for the sheet origin.');
    return { x: Number(origin.x), y: Number(origin.y) };
  };

  const downloadDxf = () => {
    try {
      const dxf = overlayDxf(state, pages, dxfPage, { units, origin: units === 'real-mm' ? { x: 0, y: 0 } : readOrigin() });
      download(dxf, `${name}-page${dxfPage + 1}-overlays.dxf`, 'application/dxf');
      onDone(`DXF downloaded for page ${dxfPage + 1}. Open it in AutoCAD or attach it as an xref ${units === 'real-mm' ? 'in model space' : 'in the layout'} at 0,0.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not export the DXF.');
    }
  };
  const downloadDwgData = () => {
    try {
      const overlays = dwgOverlays(state, pages, { unit, origin: readOrigin(), layouts });
      download(JSON.stringify(overlays, null, 2), `${name}-dwg-overlays.json`, 'application/json');
      onDone(`DWG overlay data downloaded for ${overlays.length} room${overlays.length === 1 ? '' : 's'}. Use it with tools/save_dwg.py.`);
    } catch (cause) {
      setDwgError(cause instanceof Error ? cause.message : 'Could not export the DWG overlay data.');
    }
  };
  const originFields = <>
    <label>Origin X<input aria-label="Sheet origin X" inputMode="decimal" value={origin.x} onChange={event => { setOrigin({ ...origin, x: event.target.value }); setError(''); setDwgError(''); }}/></label>
    <label>Origin Y<input aria-label="Sheet origin Y" inputMode="decimal" value={origin.y} onChange={event => { setOrigin({ ...origin, y: event.target.value }); setError(''); setDwgError(''); }}/></label>
  </>;

  return <dialog className="help-dialog dwg-export-dialog" ref={dialog} aria-labelledby="dwg-title"
    onKeyDown={event => event.stopPropagation()} onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="help-heading"><h2 id="dwg-title">Export for CAD</h2>
      <button type="button" className="icon-button" aria-label="Close CAD export" onClick={onClose}><X size={18}/></button>
    </div>
    <p>Downloads one page’s rooms, routes, points, callouts and revision clouds as a DXF, on layers named PDFO-…, for AutoCAD or any CAD app. Rooms are outlines; colours are the nearest AutoCAD colours.</p>
    {dxfUsed.length ? <form onSubmit={event => { event.preventDefault(); downloadDxf(); }}>
      <fieldset><legend>DXF</legend>
        <label>Page
          <select aria-label="DXF page" value={dxfPage} onChange={event => { setDxfPage(Number(event.target.value)); setError(''); }}>
            {dxfUsed.map(page => <option key={page} value={page}>Page {page + 1}</option>)}
          </select>
        </label>
        <label>Units
          <select aria-label="DXF units" value={units} onChange={event => { setUnits(event.target.value as DxfUnits); setError(''); }}>
            {(Object.keys(DXF_UNITS) as DxfUnits[]).map(key => <option key={key} value={key} disabled={key === 'real-mm' && !state.scales?.[dxfPage]}>{DXF_UNITS[key]}{key === 'real-mm' && !state.scales?.[dxfPage] ? ' – set a page scale' : ''}</option>)}
          </select>
        </label>
        {units !== 'real-mm' && originFields}
      </fieldset>
      <p className="dwg-hint">{units === 'real-mm'
        ? 'Real-world units use the page scale, so the DXF lines up with the model space of the drawing the PDF came from, when that drawing is in millimetres with its origin at the plan’s lower-left corner. Move it into place if not.'
        : 'Sheet units line up with a layout plotted 1:1 with the whole sheet on the page. The origin is the paper-space coordinate of the sheet’s lower-left corner, usually 0, 0. If the printer has margins, use the negative margins, for example -5, -5.'}</p>
      {error && <p role="alert">{error}</p>}
      <button className="primary-button"><ArrowDownToLine size={15}/> Download DXF</button>
    </form> : <p role="status">There is nothing to export yet.</p>}
    <details className="dwg-advanced">
      <summary>Advanced: data for the DWG save tool (experimental)<ChevronDown size={12}/></summary>
      <p>Downloads the visible room outlines, colours and opacity as paper-space coordinates for <code>tools/save_dwg.py</code>, which adds them to a copy of the original DWG as native hatches. It needs Python and ODA File Converter.</p>
      {used.length ? <form onSubmit={event => { event.preventDefault(); downloadDwgData(); }}>
        <fieldset><legend>Layout for each page</legend>
          {used.map(page => <label key={page}>Page {page + 1}
            <input aria-label={`Layout for page ${page + 1}`} value={layouts[page] ?? ''} maxLength={255}
              onChange={event => { setLayouts({ ...layouts, [page]: event.target.value }); setDwgError(''); }}/>
          </label>)}
        </fieldset>
        <fieldset><legend>Sheet</legend>
          <label>Paper units
            <select aria-label="Paper units" value={unit} onChange={event => setUnit(event.target.value as SheetUnit)}>
              {(Object.keys(SHEET_UNITS) as SheetUnit[]).map(key => <option key={key} value={key}>{SHEET_UNITS[key].label}</option>)}
            </select>
          </label>
          {units === 'real-mm' && originFields}
        </fieldset>
        {dwgError && <p role="alert">{dwgError}</p>}
        <button className="secondary-button"><ArrowDownToLine size={15}/> Download overlay data</button>
      </form> : <p role="status">There are no visible rooms to export.</p>}
    </details>
  </dialog>;
}

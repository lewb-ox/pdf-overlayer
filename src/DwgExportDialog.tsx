import { useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, X } from 'lucide-react';
import { download } from './files';
import { SHEET_UNITS, dwgOverlays, dwgPages, type SheetUnit } from './dwgExport';
import type { EditorState, PageInfo } from './model';

export function DwgExportDialog({ state, pages, filename, onClose, onDone }: {
  state: EditorState; pages: PageInfo[]; filename: string; onClose: () => void; onDone: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const used = dwgPages(state);
  const [unit, setUnit] = useState<SheetUnit>('mm');
  const [origin, setOrigin] = useState({ x: '0', y: '0' });
  const [layouts, setLayouts] = useState<Record<number, string>>(() =>
    Object.fromEntries(used.map(page => [page, `Layout${page + 1}`])));
  const [error, setError] = useState('');
  useEffect(() => { dialog.current?.showModal(); }, []);

  const submit = () => {
    try {
      const x = Number(origin.x), y = Number(origin.y);
      if (origin.x.trim() === '' || origin.y.trim() === '') throw new Error('Enter numbers for the sheet origin.');
      const overlays = dwgOverlays(state, pages, { unit, origin: { x, y }, layouts });
      const name = filename.replace(/\.pdf$/i, '').replace('Example · ', '').replace(/-overlays$/i, '') || 'Plan overlay';
      download(JSON.stringify(overlays, null, 2), `${name}-dwg-overlays.json`, 'application/json');
      onDone(`DWG overlay data downloaded for ${overlays.length} room${overlays.length === 1 ? '' : 's'}. Use it with tools/save_dwg.py.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not export the DWG overlay data.');
    }
  };

  return <dialog className="help-dialog dwg-export-dialog" ref={dialog} aria-labelledby="dwg-title"
    onKeyDown={event => event.stopPropagation()} onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="help-heading"><h2 id="dwg-title">Export overlays for DWG</h2>
      <button type="button" className="icon-button" aria-label="Close DWG export" onClick={onClose}><X size={18}/></button>
    </div>
    <p>Downloads the visible room outlines, colours and opacity as paper-space coordinates for the experimental DWG save tool. This works when the PDF was plotted from an AutoCAD layout at 1:1, with the whole sheet on the page.</p>
    {used.length ? <form onSubmit={event => { event.preventDefault(); submit(); }}>
      <fieldset><legend>Layout for each page</legend>
        {used.map(page => <label key={page}>Page {page + 1}
          <input aria-label={`Layout for page ${page + 1}`} value={layouts[page] ?? ''} maxLength={255}
            onChange={event => { setLayouts({ ...layouts, [page]: event.target.value }); setError(''); }}/>
        </label>)}
      </fieldset>
      <fieldset><legend>Sheet</legend>
        <label>Paper units
          <select aria-label="Paper units" value={unit} onChange={event => setUnit(event.target.value as SheetUnit)}>
            {(Object.keys(SHEET_UNITS) as SheetUnit[]).map(key => <option key={key} value={key}>{SHEET_UNITS[key].label}</option>)}
          </select>
        </label>
        <label>Origin X<input aria-label="Sheet origin X" inputMode="decimal" value={origin.x} onChange={event => { setOrigin({ ...origin, x: event.target.value }); setError(''); }}/></label>
        <label>Origin Y<input aria-label="Sheet origin Y" inputMode="decimal" value={origin.y} onChange={event => { setOrigin({ ...origin, y: event.target.value }); setError(''); }}/></label>
      </fieldset>
      <p className="dwg-hint">The origin is the paper-space coordinate of the sheet’s lower-left corner. It is usually 0, 0. If the printer has margins, use the negative margins, for example -5, -5. To check, run <code>ID</code> on the sheet corner in the layout.</p>
      {error && <p role="alert">{error}</p>}
      <button className="primary-button"><ArrowDownToLine size={15}/> Download overlay data</button>
    </form> : <p role="status">There are no visible rooms to export.</p>}
  </dialog>;
}

import { useEffect, useMemo, useRef } from 'react';
import { ArrowDownToLine, X } from 'lucide-react';
import { download } from './files';
import { buildSchedule, scheduleCsv } from './schedule';
import { formatArea, formatLength } from './measure';
import type { EditorState } from './model';

/** Shows every placed point by room, with totals, a CSV download and the PDF export option. */
export function ScheduleDialog({ state, filename, onInclude, onClose, onDone }: {
  state: EditorState; filename: string; onInclude: (include: boolean) => void; onClose: () => void; onDone: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const schedule = useMemo(() => buildSchedule(state), [state]);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const name = filename.replace(/\.pdf$/i, '').replace('Example · ', '').replace(/-overlays$/i, '') || 'Plan overlay';
  const empty = !schedule.rows.length && !schedule.routes.length;

  return <dialog className="help-dialog schedule-dialog" ref={dialog} aria-labelledby="schedule-title"
    onKeyDown={event => event.stopPropagation()} onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="help-heading"><h2 id="schedule-title">Schedule and counts</h2>
      <button type="button" className="icon-button" aria-label="Close schedule" onClick={onClose}><X size={18}/></button>
    </div>
    {empty ? <p role="status">There are no points or routes yet. Choose a point type under Points and click the plan to place one, or draw a route with the Route tool.</p> : <>
      <p>Every placed point, grouped by the room it is in, then every route. A point outside every visible room is listed as “Not in a marked room”. Lengths and areas need a page scale.</p>
      <div className="schedule-totals" aria-label="Totals">
        {schedule.totals.map(({ type, count }) => <span key={type.id}><b style={{ color: type.color }}>{type.code}</b> {type.label} <strong>{count}</strong></span>)}
        {schedule.routeTotals.map(({ type, count, metres, unmeasured }) => <span key={type.id}>
          <svg className="route-sample" width="22" height="8" aria-hidden="true"><line x1="1" y1="4" x2="21" y2="4" stroke={type.color} strokeWidth="2" strokeDasharray={type.dash?.join(' ')}/></svg>
          {type.label} <strong>{count - unmeasured ? formatLength(metres) + (unmeasured ? ` + ${unmeasured} unmeasured` : '') : `${count}, no scale`}</strong></span>)}
      </div>
      {schedule.rows.length > 0 && <div className="schedule-table-wrap">
        <table className="schedule-table">
          <thead><tr><th>Page</th><th>No.</th><th>Room</th><th>Point</th><th>Qty</th><th>Mounting height</th><th>Notes</th></tr></thead>
          <tbody>{schedule.rows.map(row => <tr key={row.point.id}>
            <td>{row.page + 1}</td><td>{row.roomNumber ?? ''}</td><td>{row.room}{row.roomArea !== undefined && <small> · {formatArea(row.roomArea)}</small>}</td>
            <td><b style={{ color: row.type.color }}>{row.type.code}</b> {row.type.label}</td>
            <td>{row.quantity}</td><td>{row.mountingHeight}</td><td>{row.notes}</td>
          </tr>)}</tbody>
        </table>
      </div>}
      {schedule.routes.length > 0 && <div className="schedule-table-wrap">
        <table className="schedule-table" aria-label="Routes">
          <thead><tr><th>Page</th><th>Route</th><th>Length</th><th>Notes</th></tr></thead>
          <tbody>{schedule.routes.map(r => <tr key={r.route.id}>
            <td>{r.page + 1}</td><td>{r.type.label}</td><td>{r.metres === undefined ? 'No page scale' : formatLength(r.metres)}</td><td>{r.notes}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    </>}
    <label className="schedule-include"><input type="checkbox" checked={!!state.scheduleInPdf} onChange={event => onInclude(event.target.checked)}/>
      Add the schedule to the end of the exported PDF</label>
    <button className="primary-button" disabled={empty} onClick={() => {
      download(scheduleCsv(schedule), `${name}-schedule.csv`, 'text/csv;charset=utf-8');
      onDone(`Schedule downloaded with ${schedule.rows.length} point${schedule.rows.length === 1 ? '' : 's'} and ${schedule.routes.length} route${schedule.routes.length === 1 ? '' : 's'}. It opens in Excel or any spreadsheet app.`);
    }}><ArrowDownToLine size={15}/> Download schedule (CSV)</button>
  </dialog>;
}

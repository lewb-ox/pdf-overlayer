import { useEffect, useMemo, useRef } from 'react';
import { ArrowDownToLine, X } from 'lucide-react';
import { download } from './files';
import { buildSchedule, scheduleCsv } from './schedule';
import type { EditorState } from './model';

/** Shows every placed point by room, with totals, a CSV download and the PDF export option. */
export function ScheduleDialog({ state, filename, onInclude, onClose, onDone }: {
  state: EditorState; filename: string; onInclude: (include: boolean) => void; onClose: () => void; onDone: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const schedule = useMemo(() => buildSchedule(state), [state]);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const name = filename.replace(/\.pdf$/i, '').replace('Example · ', '').replace(/-overlays$/i, '') || 'Plan overlay';
  const empty = !schedule.rows.length;

  return <dialog className="help-dialog schedule-dialog" ref={dialog} aria-labelledby="schedule-title"
    onKeyDown={event => event.stopPropagation()} onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="help-heading"><h2 id="schedule-title">Point schedule</h2>
      <button type="button" className="icon-button" aria-label="Close schedule" onClick={onClose}><X size={18}/></button>
    </div>
    {empty ? <p role="status">There are no points yet. Choose a point type under Points and click the plan to place one.</p> : <>
      <p>Every placed point, grouped by the room it is in. A point outside every visible room is listed as “Not in a marked room”.</p>
      <div className="schedule-totals" aria-label="Totals">
        {schedule.totals.map(({ type, count }) => <span key={type.id}><b style={{ color: type.color }}>{type.code}</b> {type.label} <strong>{count}</strong></span>)}
      </div>
      <div className="schedule-table-wrap">
        <table className="schedule-table">
          <thead><tr><th>Page</th><th>No.</th><th>Room</th><th>Point</th><th>Qty</th><th>Mounting height</th><th>Notes</th></tr></thead>
          <tbody>{schedule.rows.map(row => <tr key={row.point.id}>
            <td>{row.page + 1}</td><td>{row.roomNumber ?? ''}</td><td>{row.room}</td>
            <td><b style={{ color: row.type.color }}>{row.type.code}</b> {row.type.label}</td>
            <td>{row.quantity}</td><td>{row.mountingHeight}</td><td>{row.notes}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </>}
    <label className="schedule-include"><input type="checkbox" checked={!!state.scheduleInPdf} onChange={event => onInclude(event.target.checked)}/>
      Add the schedule to the end of the exported PDF</label>
    <button className="primary-button" disabled={empty} onClick={() => {
      download(scheduleCsv(schedule), `${name}-schedule.csv`, 'text/csv;charset=utf-8');
      onDone(`Schedule downloaded with ${schedule.rows.length} point${schedule.rows.length === 1 ? '' : 's'}. It opens in Excel or any spreadsheet app.`);
    }}><ArrowDownToLine size={15}/> Download schedule (CSV)</button>
  </dialog>;
}

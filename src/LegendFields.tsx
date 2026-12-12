import { useEffect, useId, useState } from 'react';
import { ISSUE_STATUSES, LEGEND_PARTS, LEGEND_TEXT_FIELDS, PROJECT_FIELD_LIMITS, type Legend, type LegendPart, type LegendTextField, type ProjectInfo } from './model';

type FieldType = 'text' | 'multiline' | 'date' | 'status';
function LegendField({ label, value, maxLength, type = 'text', placeholder, onSave }: { label: string; value: string; maxLength: number; type?: FieldType; placeholder?: string; onSave: (value: string) => void }) {
  const [draft, setDraft] = useState(value);
  const id = useId();
  useEffect(() => setDraft(value), [value]);
  const save = (next = draft) => { if (next !== value) onSave(next); };
  const attributes = { value: draft, maxLength, placeholder, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(e.target.value), onBlur: () => save() };
  return <div className="legend-field"><label htmlFor={id}>{label}</label>
    {type === 'multiline' ? <textarea id={id} {...attributes} rows={3}/>
      // A date picker may not blur between picks, so save each complete date as it changes.
      : type === 'date' ? <input id={id} type="date" {...attributes} onChange={e => { setDraft(e.target.value); if (!e.target.value || /^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) save(e.target.value); }}/>
      : <input id={id} {...attributes} list={type === 'status' ? `${id}-statuses` : undefined}/>}
    {type === 'status' && <datalist id={`${id}-statuses`}>{ISSUE_STATUSES.map(status => <option key={status} value={status}/>)}</datalist>}
  </div>;
}

const TEXT_LABELS: Record<LegendTextField, string> = { title: 'title', subtitle: 'subtitle', note: 'notes', footer: 'footer' };

/** Legend text for the current page. Each field shows the project value until the page overrides it. */
export function LegendFields({ legend, inherited, onChange, onReset }: {
  legend: Legend;
  inherited: Record<LegendTextField, string>;
  onChange: (update: Partial<Legend>) => void;
  onReset: () => void;
}) {
  const overridden = LEGEND_TEXT_FIELDS.some(field => legend[field] !== undefined);
  return <details className="legend-fields"><summary>Edit legend text</summary>
    <p className="legend-fields-hint">For this page only. Set text for every page under Project details.</p>
    {LEGEND_TEXT_FIELDS.map(field => <LegendField key={field} label={`Legend ${TEXT_LABELS[field]}`} value={legend[field] ?? inherited[field]}
      maxLength={PROJECT_FIELD_LIMITS[field]} type={field === 'note' || field === 'footer' ? 'multiline' : 'text'}
      onSave={value => onChange({ [field]: value })}/>)}
    {overridden && <button type="button" className="text-button" onClick={onReset}>Use project text on this page</button>}
  </details>;
}

/** Project-wide legend text and issue details, shared by every page. */
export function ProjectFields({ info, defaultTitle, onChange, inline = false }: { info: ProjectInfo; defaultTitle: string; onChange: (update: ProjectInfo) => void; inline?: boolean }) {
  const field = (key: keyof ProjectInfo, label: string, type: FieldType = 'text', fallback = '', placeholder?: string) =>
    <LegendField label={label} value={info[key] ?? fallback} maxLength={PROJECT_FIELD_LIMITS[key]} type={type} placeholder={placeholder} onSave={value => onChange({ [key]: value })}/>;
  const content = <>
    <p className="legend-fields-hint">Used on every page unless a page has its own legend text.</p>
    {field('title', 'Project legend title', 'text', defaultTitle)}
    {field('subtitle', 'Project legend subtitle', 'text', 'AV category overlay')}
    {field('note', 'Project legend notes', 'multiline')}
    {field('footer', 'Project legend footer', 'multiline')}
    <h3>Issue details</h3>
    <p className="legend-fields-hint">Printed at the foot of every legend. Leave blank to omit.</p>
    {field('drawingNumber', 'Drawing number', 'text', '', 'e.g. AV-GF-001')}
    {field('revision', 'Revision', 'text', '', 'e.g. P01')}
    {field('status', 'Status', 'status', '', 'e.g. For pricing')}
    {field('issueDate', 'Issue date', 'date')}
    {field('issuedBy', 'Issued by')}
  </>;
  // Inline in the project details window; collapsed in the side panel.
  return inline ? <div className="legend-fields project-fields">{content}</div>
    : <details className="legend-fields project-fields"><summary>Project details</summary>{content}</details>;
}

const PART_LABELS: Record<LegendPart, string> = { rooms: 'Rooms and colour key', points: 'Points', routes: 'Routes', notes: 'Notes and footer', issue: 'Issue details' };

/** Which sections this page's legend shows, for example to keep a contractor copy simple. */
export function LegendParts({ legend, onChange }: { legend: Legend; onChange: (hide: LegendPart[] | undefined) => void }) {
  const hidden = new Set(legend.hide ?? []);
  return <fieldset className="legend-parts"><legend>Show in legend on this page</legend>
    {LEGEND_PARTS.map(part => <label key={part}><input type="checkbox" checked={!hidden.has(part)} onChange={e => {
      const next = new Set(hidden);
      if (e.target.checked) next.delete(part); else next.add(part);
      onChange(next.size ? LEGEND_PARTS.filter(p => next.has(p)) : undefined);
    }}/>{PART_LABELS[part]}</label>)}
    {hidden.has('rooms') && <p className="legend-fields-hint">Room numbers stay on the plan.</p>}
  </fieldset>;
}

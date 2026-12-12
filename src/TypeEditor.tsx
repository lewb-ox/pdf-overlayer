import { useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
import { POINT_LIMITS, type PointType } from './points';
import { ROUTE_LIMITS, type RouteType } from './routes';

/** Line styles offered for route types, as PDF dash patterns. */
export const ROUTE_STYLES: { label: string; dash: number[] }[] = [
  { label: 'Solid', dash: [] },
  { label: 'Dashed', dash: [8, 3] },
  { label: 'Dotted', dash: [2, 2] },
  { label: 'Dash-dot', dash: [6, 2, 2, 2] },
  { label: 'Long dash', dash: [12, 4] },
];
const styleIndex = (dash: number[]) => Math.max(0, ROUTE_STYLES.findIndex(style => style.dash.join() === dash.join()));

type Props = {
  /** Why the type can't be removed, or null when it can. Omit for a new type. */
  removeBlocked?: string | null;
  onCancel: () => void;
  onRemove?: () => void;
} & ({ kind: 'point'; value: Omit<PointType, 'id'>; onSave: (value: Omit<PointType, 'id'>) => void }
  | { kind: 'route'; value: Omit<RouteType, 'id'>; onSave: (value: Omit<RouteType, 'id'>) => void });

/** Adds or edits a project's own point or route type: name, code or line style, and colour. */
export function TypeEditor(props: Props) {
  const isPoint = props.kind === 'point';
  const [label, setLabel] = useState(props.value.label);
  const [code, setCode] = useState(isPoint ? (props.value as PointType).code : '');
  const [color, setColor] = useState(props.value.color);
  const [style, setStyle] = useState(isPoint ? 0 : styleIndex((props.value as RouteType).dash));
  const valid = label.trim().length > 0 && (!isPoint || code.trim().length > 0);
  const save = () => {
    if (!valid) return;
    if (props.kind === 'point') props.onSave({ ...props.value, label: label.trim(), code: code.trim().toUpperCase(), color });
    else props.onSave({ ...props.value, label: label.trim(), color, dash: ROUTE_STYLES[style].dash });
  };
  const noun = isPoint ? 'point type' : 'route type';
  return <form className="type-editor" aria-label={props.onRemove ? `Edit ${noun}` : `New ${noun}`} onSubmit={e => { e.preventDefault(); save(); }}
    onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); props.onCancel(); } }}>
    <label>Name<input autoFocus value={label} maxLength={isPoint ? POINT_LIMITS.label : ROUTE_LIMITS.label} placeholder={isPoint ? 'e.g. Ceiling speaker' : 'e.g. Containment 50 mm'} onChange={e => setLabel(e.target.value)}/></label>
    <div className="type-editor-row">
      {isPoint ? <label>Code on plan<input value={code} maxLength={POINT_LIMITS.code} placeholder="e.g. SPK" onChange={e => setCode(e.target.value)}/></label>
        : <label>Line style<select value={style} onChange={e => setStyle(Number(e.target.value))}>{ROUTE_STYLES.map((s, i) => <option key={s.label} value={i}>{s.label}</option>)}</select></label>}
      <label>Colour<input type="color" value={color} onChange={e => setColor(e.target.value)}/></label>
    </div>
    <div className="type-editor-actions">
      {props.onRemove && <button type="button" className="text-danger" disabled={!!props.removeBlocked} title={props.removeBlocked ?? undefined} onClick={props.onRemove}><Trash2 size={12}/> Remove</button>}
      <span/>
      <button type="button" className="secondary-button" onClick={props.onCancel}>Cancel</button>
      <button className="primary-button" disabled={!valid}><Check size={13}/> {props.onRemove ? 'Save' : 'Add'}</button>
    </div>
    {props.removeBlocked && <p className="inspector-note">{props.removeBlocked}</p>}
  </form>;
}

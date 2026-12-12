import { useLayoutEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { CALLOUT_TEXT_LIMIT } from './model';

export function CalloutEditor({ initialText, anchor, onSave, onCancel }: {
  initialText: string;
  /** CSS selector for the callout on the plan; the editor opens beside it. */
  anchor?: string;
  onSave: (text: string) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(initialText);
  const form = useRef<HTMLFormElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  // Open beside the callout: below it when there is room, otherwise above, kept inside the plan area.
  useLayoutEffect(() => {
    const editor = form.current, area = editor?.offsetParent as HTMLElement | null;
    const target = anchor && area ? area.querySelector(anchor) : null;
    if (!editor || !area || !target) return;
    const a = area.getBoundingClientRect(), t = target.getBoundingClientRect();
    const w = editor.offsetWidth, h = editor.offsetHeight, gap = 10;
    const below = t.bottom - a.top + gap, above = t.top - a.top - h - gap;
    const top = below + h <= a.height - 8 ? below : above >= 8 ? above : Math.max(8, a.height - h - 8);
    const left = Math.min(Math.max(8, t.left - a.left + t.width / 2 - w / 2), a.width - w - 8);
    setPlace({ left, top });
  }, [anchor]);
  return <form ref={form} className={`callout-editor ${place ? 'is-anchored' : ''}`} style={place ? { left: place.left, top: place.top } : undefined} aria-label={initialText ? 'Edit callout' : 'Add callout'}
    onSubmit={event => { event.preventDefault(); if (text.trim()) onSave(text.trim()); }}
    onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); onCancel(); } }}>
    <label htmlFor="callout-text">Callout note</label>
    <textarea id="callout-text" autoFocus rows={3} maxLength={CALLOUT_TEXT_LIMIT} value={text}
      onChange={event => setText(event.target.value)}/>
    <div className="callout-actions">
      <button type="button" className="secondary-button" onClick={onCancel}>Cancel</button>
      <button className="primary-button" disabled={!text.trim()}><Check size={14}/>{initialText ? 'Save changes' : 'Add callout'}</button>
    </div>
  </form>;
}

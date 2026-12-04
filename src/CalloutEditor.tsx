import { useState } from 'react';
import { Check } from 'lucide-react';
import { CALLOUT_TEXT_LIMIT } from './model';

export function CalloutEditor({ initialText, onSave, onCancel }: {
  initialText: string;
  onSave: (text: string) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(initialText);
  return <form className="callout-editor" aria-label={initialText ? 'Edit callout' : 'Add callout'}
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

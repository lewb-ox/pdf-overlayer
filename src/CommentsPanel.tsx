import { useEffect, useId, useRef, useState } from 'react';
import { ArrowDownToLine, MessageSquarePlus, X } from 'lucide-react';
import { COMMENT_LIMIT, type Point } from './model';
import type { PdfComment } from './pdfComments';

export type CommentDraft =
  | { kind: 'add'; point: Point; page: number }
  | { kind: 'edit'; comment: PdfComment }
  | { kind: 'reply'; comment: PdfComment };

interface Props {
  comments: PdfComment[];
  page: number;
  selected: string | null;
  draft: CommentDraft | null;
  placing: boolean;
  busy: boolean;
  canSubmit: boolean;
  disabled: boolean;
  author: string;
  onSelect: (comment: PdfComment) => void;
  onClose: () => void;
  onPlace: () => void;
  onAddToPage: () => void;
  onDraft: (draft: CommentDraft | null) => void;
  onSave: (text: string, author: string) => void;
  onSubmit: () => void;
}

export function CommentsPanel(props: Props) {
  const [currentPage, setCurrentPage] = useState(false);
  const items = props.comments.filter(comment => !currentPage || comment.page === props.page);
  const byId = new Map(props.comments.map(comment => [comment.id, comment]));
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    listRef.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [props.selected, currentPage]);
  const composer = props.draft;
  const editing = composer?.kind === 'edit';
  const formId = composer?.kind === 'add' ? 'new' : composer?.comment.id;
  return <aside className="comments-panel" id="pdf-comments" aria-labelledby="comments-title" inert={props.busy || undefined}>
    <div className="comments-heading">
      <h2 id="comments-title">Comments</h2>
      <button className="icon-button" type="button" aria-label="Close comments" onClick={props.onClose}><X size={17}/></button>
    </div>
    <div className="comment-controls">
      <select aria-label="Comment pages" value={currentPage ? 'page' : 'all'} onChange={event => setCurrentPage(event.target.value === 'page')}>
        <option value="all">All pages</option><option value="page">Current page</option>
      </select>
      <button className="secondary-button" type="button" aria-pressed={props.placing} disabled={props.disabled || !!composer} onClick={props.onPlace}>
        <MessageSquarePlus size={15}/> {props.placing ? 'Cancel placement' : 'Add comment'}
      </button>
    </div>
    <div className="comments-scroll">
      {props.placing && <p className="comment-hint" role="status">Click the plan to place a comment, or <button className="comment-link" onClick={props.onAddToPage}>add to page</button>.</p>}
      {composer && <CommentForm key={composer.kind + formId} title={editing ? 'Edit comment' : composer.kind === 'reply' ? 'Reply' : `New comment · Page ${composer.page + 1}`}
        initialText={editing ? composer.comment.text : ''} author={editing ? undefined : props.author}
        onSave={props.onSave} onCancel={() => props.onDraft(null)}/>}
      {items.length === 0 ? <p className="comment-hint">{currentPage ? 'No comments on this page.' : 'No comments in this PDF.'}</p> :
        <ol ref={listRef} className="comment-list">
          {items.map(comment => {
            const selected = props.selected === comment.id;
            const parent = comment.replyTo && byId.get(comment.replyTo);
            return <li key={comment.id} className={selected ? 'is-selected' : undefined}>
              <button type="button" className="comment-entry" aria-current={selected || undefined} onClick={() => props.onSelect(comment)} disabled={props.disabled || props.placing}>
                <span className="comment-meta"><strong>{comment.author || 'Unknown author'}</strong><span>Page {comment.page + 1}</span></span>
                {parent && <span className="comment-caption">Reply to {parent.author || 'unknown author'}</span>}
                <span className="comment-text">{comment.text || `${comment.subtype} annotation without text`}</span>
              </button>
              {selected && !composer && !props.placing && <div className="comment-actions">
                <button className="comment-link" onClick={() => props.onDraft({ kind: 'reply', comment })} disabled={props.disabled || !comment.point}>Reply</button>
                {comment.editable && <button className="comment-link" onClick={() => props.onDraft({ kind: 'edit', comment })} disabled={props.disabled}>Edit</button>}
              </div>}
            </li>;
          })}
        </ol>}
    </div>
    <div className="comments-footer">
      <button className="primary-button" title="Download a PDF copy with the comments, without room overlays" disabled={!props.canSubmit || props.disabled || !!composer} onClick={props.onSubmit}>
        <ArrowDownToLine size={15}/> Download PDF with comments
      </button>
      <small>Comments only, without your mark-up. For colleagues reviewing the drawing.</small>
    </div>
  </aside>;
}

export function CommentForm({ title, initialText, author, singleLine, onSave, onCancel }: {
  title: string;
  initialText: string;
  author?: string;
  singleLine?: boolean;
  onSave: (text: string, author: string) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(initialText);
  const [name, setName] = useState(author ?? '');
  const fieldId = useId();
  const fieldRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  useEffect(() => { fieldRef.current?.focus(); }, []);
  return <form className="comment-form" onSubmit={event => {
    event.preventDefault();
    if (text.trim() && text.length <= COMMENT_LIMIT) onSave(singleLine ? text : text.trim(), name.trim());
  }}>
    <h3>{title}</h3>
    {author !== undefined && <label>Author <span>(optional)</span><input value={name} maxLength={100} onChange={event => setName(event.target.value)}/></label>}
    <div><label htmlFor={fieldId}>Comment</label>
      {singleLine ? <input id={fieldId} ref={el => { fieldRef.current = el; }} value={text} maxLength={COMMENT_LIMIT} required onChange={event => setText(event.target.value)}/> :
        <textarea id={fieldId} ref={el => { fieldRef.current = el; }} value={text} maxLength={COMMENT_LIMIT} required rows={3} onChange={event => setText(event.target.value)}/>}
    </div>
    {text.length > COMMENT_LIMIT && <p className="comment-caption">Shorten this comment before saving.</p>}
    <div className="comment-actions">
      <button className="secondary-button" type="button" onClick={onCancel}>Cancel</button>
      <button className="primary-button" type="submit" disabled={!text.trim() || text.length > COMMENT_LIMIT}>Save comment</button>
    </div>
  </form>;
}

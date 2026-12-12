import { useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, MessageSquarePlus, X } from 'lucide-react';
import { submitDxfComments, type DxfReview } from './dxfComments';
import { CommentForm } from './CommentsPanel';
import { download } from './files';
import { LIMITS } from './limits';

export function DxfCommentsDialog({ filename, review, onClose }: { filename: string; review: DxfReview; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [edits, setEdits] = useState<Record<number, string>>({});
  const [additions, setAdditions] = useState<string[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const comments = [...review.comments.map((comment, index) => edits[index] ?? comment.text), ...additions];
  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    if (!dirty && editing === null) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, editing]);

  const close = () => {
    if ((dirty || editing !== null) && !window.confirm('Close without downloading your DXF comment changes?')) return;
    onClose();
  };
  const save = (text: string) => {
    if (editing === null) return;
    if (editing < review.comments.length) setEdits({ ...edits, [editing]: text });
    else setAdditions(comments.slice(review.comments.length).map((value, index) => index === editing - review.comments.length ? text : value)
      .concat(editing === comments.length ? [text] : []));
    setEditing(null);
    setDirty(true);
    setMessage('');
    setError('');
  };
  const submit = () => {
    try {
      const bytes = submitDxfComments(review, edits, additions);
      download(bytes, filename.replace(/(?:-comments)?\.dxf$/i, '') + '-comments.dxf', 'application/octet-stream');
      setDirty(false);
      setMessage('DXF copy downloaded.');
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not write the DXF comments.');
    }
  };
  return <dialog className="help-dialog dxf-comments-dialog" ref={dialog} aria-labelledby="dxf-title"
    onKeyDown={event => event.stopPropagation()} onCancel={event => { event.preventDefault(); close(); }}>
    <div className="help-heading"><h2 id="dxf-title">DXF comments</h2>
      <button className="icon-button" aria-label="Close DXF comments" onClick={close}><X size={18}/></button>
    </div>
    <p className="dxf-filename">{filename}</p>
    <p>These are file-level notes, not drawing markups. AutoCAD ignores them and may remove them when saving the drawing.</p>
    <div className="comment-controls">
      <button className="secondary-button" disabled={editing !== null || comments.length >= LIMITS.dxfComments} onClick={() => setEditing(comments.length)}><MessageSquarePlus size={15}/> Add comment</button>
    </div>
    {editing !== null && <CommentForm key={editing} title={editing === comments.length ? 'New DXF comment' : 'Edit DXF comment'} singleLine
      initialText={comments[editing] ?? ''} onSave={save} onCancel={() => setEditing(null)}/>}
    {comments.length ? <ol className="comment-list dxf-comment-list">
      {comments.map((comment, index) => <li key={index}><span className="comment-text">{comment || 'Empty comment'}</span>
        <button className="comment-link" disabled={editing !== null} aria-label={`Edit DXF comment ${index + 1}`} onClick={() => setEditing(index)}>Edit</button>
      </li>)}
    </ol> : <p className="comment-hint">No comments in this DXF.</p>}
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    <button className="primary-button" disabled={!dirty || editing !== null} onClick={submit}><ArrowDownToLine size={15}/> Download DXF with comments</button>
  </dialog>;
}

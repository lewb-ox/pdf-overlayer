import type { EditorState } from './model';

/** Undo keeps at most this many earlier states. */
export const HISTORY_LIMIT = 80;

/**
 * `base` is set while a continuous edit (dragging a colour picker or slider) is in progress:
 * it holds the state from before the edit began, so the whole edit becomes one undo step when it settles.
 */
export interface History { past: EditorState[]; present: EditorState; future: EditorState[]; base?: EditorState }
export type HistoryAction =
  | { type: 'commit' | 'reset' | 'preview'; state: EditorState }
  | { type: 'settle' | 'undo' | 'redo' };

const push = (past: EditorState[], state: EditorState) => [...past.slice(-(HISTORY_LIMIT - 1)), state];

/** Records a pending continuous edit as a single undo step. */
function settle(history: History): History {
  if (!history.base) return history;
  const { base, ...rest } = history;
  return base === history.present ? rest : { ...rest, past: push(history.past, base), future: [] };
}

export function historyReducer(current: History, action: HistoryAction): History {
  if (action.type === 'reset') return { past: [], present: action.state, future: [] };
  if (action.type === 'preview') return { ...current, present: action.state, base: current.base ?? current.present };
  const history = settle(current);
  if (action.type === 'settle') return history;
  if (action.type === 'commit') return { past: push(history.past, history.present), present: action.state, future: [] };
  if (action.type === 'undo' && history.past.length) return { past: history.past.slice(0, -1), present: history.past.at(-1)!, future: [history.present, ...history.future] };
  if (action.type === 'redo' && history.future.length) return { past: [...history.past, history.present], present: history.future[0], future: history.future.slice(1) };
  return history;
}

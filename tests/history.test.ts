import { describe, expect, it } from 'vitest';
import { HISTORY_LIMIT, historyReducer, type History } from '../src/history';
import { emptyState, type EditorState } from '../src/model';

const withOpacity = (opacity: number): EditorState => ({ ...emptyState(), categories: [{ id: 'c', label: 'C', color: '#000000', opacity }] });
const start = (state = withOpacity(0.3)): History => ({ past: [], present: state, future: [] });
const opacityOf = (history: History) => history.present.categories[0].opacity;

describe('undo history for continuous edits', () => {
  it('records a whole slider drag as one undo step when it settles', () => {
    let history = start();
    for (let value = 31; value <= 85; value++) history = historyReducer(history, { type: 'preview', state: withOpacity(value / 100) });
    expect(opacityOf(history)).toBe(0.85);
    expect(history.past).toHaveLength(0);
    history = historyReducer(history, { type: 'settle' });
    expect(history.past).toHaveLength(1);
    expect(history.base).toBeUndefined();
    history = historyReducer(history, { type: 'undo' });
    expect(opacityOf(history)).toBe(0.3);
    history = historyReducer(history, { type: 'redo' });
    expect(opacityOf(history)).toBe(0.85);
  });
  it('keeps earlier steps when a long drag would previously have filled the history', () => {
    let history = start();
    for (let i = 0; i < 10; i++) history = historyReducer(history, { type: 'commit', state: withOpacity(0.1 + i / 100) });
    for (let i = 0; i < 200; i++) history = historyReducer(history, { type: 'preview', state: withOpacity(0.5 + (i % 30) / 100) });
    history = historyReducer(history, { type: 'settle' });
    expect(history.past).toHaveLength(11);
    expect(history.past[0]).toEqual(withOpacity(0.3));
  });
  it('settles an unfinished drag before undo or another edit', () => {
    let history = historyReducer(start(), { type: 'preview', state: withOpacity(0.6) });
    history = historyReducer(history, { type: 'undo' });
    expect(opacityOf(history)).toBe(0.3);
    expect(history.future).toHaveLength(1);
    history = historyReducer(start(), { type: 'preview', state: withOpacity(0.6) });
    history = historyReducer(history, { type: 'commit', state: withOpacity(0.7) });
    expect(history.past.map(state => state.categories[0].opacity)).toEqual([0.3, 0.6]);
  });
  it('records nothing when a settle has no drag to finish', () => {
    const history = start();
    expect(historyReducer(history, { type: 'settle' })).toBe(history);
  });
  it('still caps ordinary commits at the history limit', () => {
    let history = start();
    for (let i = 0; i < HISTORY_LIMIT + 20; i++) history = historyReducer(history, { type: 'commit', state: withOpacity(i / 1000) });
    expect(history.past).toHaveLength(HISTORY_LIMIT);
  });
});

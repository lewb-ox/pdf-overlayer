import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Trash2, Upload, X } from 'lucide-react';
import { SymbolGraphic } from './LegendGraphic';
import { readSymbolPack, symbolKey, type SymbolDef, type SymbolPack } from './symbols';
import { DEFAULT_SYMBOL_PACK_URL } from './config';
import { loadDefaultSymbolPack, readSymbolPacks, removeSymbolPack, saveSymbolPack } from './symbolStore';
import type { EditorState } from './model';

/**
 * Browse loaded symbol packs and add symbols to the project as point types.
 * Packs live in this browser only; a project keeps copies of the symbols it uses.
 */
export function SymbolLibraryDialog({ state, onAdd, onRemoveType, onClose }: {
  state: EditorState;
  onAdd: (pack: SymbolPack, symbol: SymbolDef) => void;
  onRemoveType: (typeId: string) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [packs, setPacks] = useState<SymbolPack[] | null>(null);
  const [packId, setPackId] = useState('');
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    // The organisation's default pack, if configured, loads first so it is always there and up to date.
    loadDefaultSymbolPack().catch((cause: unknown) => { setError(cause instanceof Error ? cause.message : "The organisation's symbol pack could not be loaded."); return null; })
      .then(defaultPack => readSymbolPacks().then(list => {
        const all = defaultPack && !list.some(p => p.id === defaultPack.id) ? [...list, defaultPack] : list;
        setPacks(all); setPackId(id => id || defaultPack?.id || all[0]?.id || '');
      }))
      .catch(() => { setPacks([]); setError('This browser could not open its symbol storage. Loaded packs will not be kept.'); });
  }, []);
  const pack = packs?.find(p => p.id === packId);

  const load = async (file: File) => {
    setError('');
    try {
      if (file.size > 5_000_000) throw new Error('This file is too large to be a symbol pack.');
      const loaded = readSymbolPack(await file.text());
      await saveSymbolPack(loaded).catch(() => setError('The pack is loaded for now, but this browser could not keep it for next time.'));
      setPacks(list => [...(list ?? []).filter(p => p.id !== loaded.id), loaded].sort((a, b) => a.name.localeCompare(b.name)));
      setPackId(loaded.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not read the symbol pack.');
    }
  };
  const forget = async () => {
    if (!pack) return;
    await removeSymbolPack(pack.id).catch(() => undefined);
    const rest = (packs ?? []).filter(p => p.id !== pack.id);
    setPacks(rest); setPackId(rest[0]?.id ?? '');
  };

  const types = state.pointTypes ?? [];
  const typeFor = (symbol: SymbolDef) => pack ? types.find(t => t.symbolId === symbolKey(pack, symbol)) : undefined;
  const counts = useMemo(() => {
    const result = new Map<string, number>();
    for (const point of state.points ?? []) result.set(point.typeId, (result.get(point.typeId) ?? 0) + 1);
    return result;
  }, [state.points]);
  const match = (symbol: SymbolDef) => !query.trim() || `${symbol.name} ${symbol.code}`.toLowerCase().includes(query.trim().toLowerCase());

  return <dialog className="help-dialog symbol-dialog" ref={dialog} aria-labelledby="symbols-title"
    onKeyDown={event => event.stopPropagation()} onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="help-heading"><h2 id="symbols-title">Symbol library</h2>
      <button type="button" className="icon-button" aria-label="Close symbol library" onClick={onClose}><X size={18}/></button>
    </div>
    <input ref={fileRef} type="file" accept=".json,application/json" hidden aria-label="Symbol pack file"
      onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void load(file); }}/>
    {packs === null ? <p role="status">Loading symbol packs…</p> : !packs.length ? <>
      <p>Symbols come from a symbol pack file (<code>.symbols.json</code>) that your organisation provides. None are built in, because symbol standards are licensed to the organisation that bought them.</p>
      <p>{DEFAULT_SYMBOL_PACK_URL ? 'Your organisation’s pack loads by itself. You can also load another pack file.' : 'Load a pack once and it stays in this browser.'} Projects keep a copy of the symbols they use, so they open the same anywhere.</p>
    </> : <>
      <div className="symbol-toolbar">
        <label className="symbol-pack-select">Pack
          <select aria-label="Symbol pack" value={packId} onChange={event => setPackId(event.target.value)}>{packs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        </label>
        <label className="symbol-search"><Search size={13}/><input aria-label="Search symbols" placeholder="Search symbols" value={query} onChange={event => setQuery(event.target.value)}/></label>
      </div>
      {pack?.notice && <p className="symbol-notice">{pack.notice}</p>}
      <div className="symbol-categories">
        {pack?.categories.map(category => {
          const symbols = pack.symbols.filter(s => s.category === category.id && match(s));
          if (!symbols.length) return null;
          return <section key={category.id} aria-label={category.name}>
            <h3><span className="symbol-category-dot" style={{ background: category.color }}/>{category.name}</h3>
            <div className="symbol-grid">
              {symbols.map(symbol => {
                const type = typeFor(symbol);
                const used = type ? counts.get(type.id) ?? 0 : 0;
                return <div key={symbol.id} className={`symbol-tile ${type ? 'added' : ''}`}>
                  <button type="button" className="symbol-add" title={symbol.attributes?.join('\n')} aria-label={`${type ? 'Use' : 'Add'} ${symbol.name}`} onClick={() => onAdd(pack, symbol)}>
                    <svg viewBox="-24 -24 48 48" width="48" height="48" aria-hidden="true">
                      <SymbolGraphic symbol={symbol} color={type?.color ?? category.color} placement={{ position: { x: 0, y: 0 }, size: 1.3 }}/>
                    </svg>
                    <span>{symbol.name}</span>
                    <small>{type ? (used ? `In project · ${used} placed` : 'In project') : symbol.code}</small>
                  </button>
                  {type && !used && <button type="button" className="icon-button symbol-remove" aria-label={`Remove ${symbol.name} from project`} onClick={() => onRemoveType(type.id)}><Trash2 size={12}/></button>}
                </div>;
              })}
            </div>
          </section>;
        })}
      </div>
    </>}
    {error && <p role="alert">{error}</p>}
    <div className="symbol-actions">
      {pack && <button type="button" className="text-button" onClick={() => void forget()}>Remove this pack from the browser</button>}
      <button type="button" className={packs?.length ? 'secondary-button' : 'primary-button'} onClick={() => fileRef.current?.click()}><Upload size={14}/> Load symbol pack</button>
    </div>
  </dialog>;
}

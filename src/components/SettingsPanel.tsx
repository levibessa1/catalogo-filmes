import { useState } from 'react';
import { BR_SCALE, DEFAULT_FILTERS } from '../../shared/config';
import type { BrRating, Filters, Meta } from '../../shared/types';
import { formatScore } from '../format';
import { clearHouseCode, loadHouseCode } from '../houseCode';

interface Props { filters: Filters; meta: Meta | null; onChange: (f: Filters) => void; onClose: () => void }

export function SettingsPanel({ filters, meta, onChange, onClose }: Props) {
  const [hasCode, setHasCode] = useState(() => loadHouseCode() !== null);
  const set = (over: Partial<Filters>) => onChange({ ...filters, ...over });
  const toggleHouse = (id: number) => {
    const next = filters.houseProviderIds.includes(id)
      ? filters.houseProviderIds.filter((x) => x !== id)
      : [...filters.houseProviderIds, id];
    if (next.length) set({ houseProviderIds: next }); // ao menos um serviço da casa
  };

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Configurações" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="close" aria-label="Fechar" onClick={onClose}>✕</button>
        <h2>Configurações</h2>

        <h3>Serviços que assinamos</h3>
        {meta ? (
          <div className="chips scroll">
            {meta.providers.map((p) => (
              <button key={p.id} type="button" className="chip" aria-pressed={filters.houseProviderIds.includes(p.id)}
                onClick={() => toggleHouse(p.id)}>{p.name}</button>
            ))}
          </div>
        ) : <p>Carregando serviços…</p>}

        <label className="field">
          Idade máxima no modo Família
          <select value={filters.familyAgeLimit} onChange={(e) => set({ familyAgeLimit: e.target.value as BrRating })}>
            {BR_SCALE.map((r) => <option key={r} value={r}>{r === 'L' ? 'Livre' : `${r} anos`}</option>)}
          </select>
        </label>

        <label className="field">
          Nota mínima: {formatScore(filters.minRating)}
          <input type="range" min={0} max={9} step={0.5} value={filters.minRating}
            onChange={(e) => set({ minRating: Number(e.target.value) })} />
        </label>

        <label className="field">
          Votos mínimos
          <select value={filters.minVotes} onChange={(e) => set({ minVotes: Number(e.target.value) })}>
            {[50, 100, 200, 500, 1000, 2000].map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </label>

        <h3>Código da casa</h3>
        <p className="code-status">{hasCode ? 'Código salvo neste aparelho' : 'Nenhum código salvo'}</p>
        {hasCode && (
          <button type="button" className="secondary" onClick={() => { clearHouseCode(); setHasCode(false); }}>Esquecer código</button>
        )}

        <button type="button" className="secondary" onClick={() => onChange(DEFAULT_FILTERS)}>Restaurar padrões</button>
      </div>
    </div>
  );
}

import { useState } from 'react';
import type { AccessType, Filters, Meta } from '../../shared/types';

const ACCESS: { id: AccessType; label: string }[] = [
  { id: 'flatrate', label: 'Assinatura' },
  { id: 'rent', label: 'Aluguel' },
  { id: 'buy', label: 'Compra' },
];

const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);

interface Props {
  filters: Filters;
  meta: Meta | null;
  onChange: (f: Filters) => void;
  onOpenSettings: () => void;
}

export function FilterBar({ filters, meta, onChange, onOpenSettings }: Props) {
  const [showGenres, setShowGenres] = useState(false);
  const [showServices, setShowServices] = useState(false);
  const set = (over: Partial<Filters>) => onChange({ ...filters, ...over });
  const houseNames = meta
    ? meta.providers.filter((p) => filters.houseProviderIds.includes(p.id)).map((p) => p.name)
    : [];
  const houseLabel = [...new Set(houseNames.map((n) => n.replace(/( Standard)? with Ads$/, '').replace(/^Amazon /, '')))].join(' · ') || 'Netflix · Prime Video';

  return (
    <div className="filters">
      <div className="row">
        <div className="segmented" role="group" aria-label="Modo">
          <button type="button" aria-pressed={filters.mode === 'familia'} onClick={() => set({ mode: 'familia' })}>Família</button>
          <button type="button" aria-pressed={filters.mode === 'casal'} onClick={() => set({ mode: 'casal' })}>Casal</button>
        </div>
        <button type="button" className="icon" aria-label="Configurações" onClick={onOpenSettings}>⚙️</button>
      </div>

      <label className="switch">
        <input type="checkbox" checked={filters.soNossos} onChange={(e) => set({ soNossos: e.target.checked })} />
        <span>Só os nossos: {houseLabel}</span>
      </label>

      {!filters.soNossos && (
        <>
          <div className="chips" role="group" aria-label="Tipo de acesso">
            {ACCESS.map((a) => (
              <button key={a.id} type="button" className="chip" aria-pressed={filters.accessTypes.includes(a.id)}
                onClick={() => set({ accessTypes: toggle(filters.accessTypes, a.id) })}>{a.label}</button>
            ))}
            <button type="button" className="chip ghost" aria-expanded={showServices} onClick={() => setShowServices(!showServices)}>
              Serviços{filters.providerIds.length ? ` (${filters.providerIds.length})` : ''} ▾
            </button>
          </div>
          {showServices && meta && (
            <div className="chips scroll" role="group" aria-label="Serviços">
              {meta.providers.map((p) => (
                <button key={p.id} type="button" className="chip" aria-pressed={filters.providerIds.includes(p.id)}
                  onClick={() => set({ providerIds: toggle(filters.providerIds, p.id) })}>{p.name}</button>
              ))}
            </div>
          )}
        </>
      )}

      <button type="button" className="link" aria-expanded={showGenres} onClick={() => setShowGenres(!showGenres)}>
        Gêneros{filters.genreIds.length ? ` (${filters.genreIds.length})` : ''} {showGenres ? '▴' : '▾'}
      </button>
      {showGenres && meta && (
        <div className="chips" role="group" aria-label="Gêneros">
          {meta.genres.map((g) => (
            <button key={g.id} type="button" className="chip" aria-pressed={filters.genreIds.includes(g.id)}
              onClick={() => set({ genreIds: toggle(filters.genreIds, g.id) })}>{g.name}</button>
          ))}
        </div>
      )}
    </div>
  );
}

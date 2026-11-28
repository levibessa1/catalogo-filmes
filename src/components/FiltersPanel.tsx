import type { AccessType, Filters, Meta } from '../../shared/types';

const ACCESS: { id: AccessType; label: string }[] = [
  { id: 'flatrate', label: 'Assinatura' },
  { id: 'rent', label: 'Aluguel' },
  { id: 'buy', label: 'Compra' },
];
const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);

interface Props { filters: Filters; meta: Meta | null; onChange: (f: Filters) => void; onClose: () => void }

export function FiltersPanel({ filters, meta, onChange, onClose }: Props) {
  const set = (over: Partial<Filters>) => onChange({ ...filters, ...over });
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Filtros" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="close" aria-label="Fechar" onClick={onClose}>✕</button>
        <h2>Filtros</h2>
        <label className="switch">
          <input type="checkbox" checked={filters.soNossos} onChange={(e) => set({ soNossos: e.target.checked })} />
          <span>Só os nossos (incluído na assinatura)</span>
        </label>
        {filters.soNossos ? (
          <p className="hint">Desligue "Só os nossos" para ver aluguel, compra e outros serviços.</p>
        ) : (
          <>
            <h3>Tipo de acesso</h3>
            <div className="chips">
              {ACCESS.map((a) => (
                <button key={a.id} type="button" className="chip" aria-pressed={filters.accessTypes.includes(a.id)}
                  onClick={() => set({ accessTypes: toggle(filters.accessTypes, a.id) })}>{a.label}</button>
              ))}
            </div>
            <h3>Serviços {filters.providerIds.length ? `(${filters.providerIds.length})` : '(todos)'}</h3>
            {meta ? (
              <div className="chips scroll">
                {meta.providers.map((p) => (
                  <button key={p.id} type="button" className="chip" aria-pressed={filters.providerIds.includes(p.id)}
                    onClick={() => set({ providerIds: toggle(filters.providerIds, p.id) })}>{p.name}</button>
                ))}
              </div>
            ) : <p className="hint">Carregando serviços…</p>}
          </>
        )}
        <button type="button" className="btn-primary" onClick={onClose}>Ver filmes</button>
      </div>
    </div>
  );
}

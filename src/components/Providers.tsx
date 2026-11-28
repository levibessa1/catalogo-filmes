import type { AccessType, MovieCard } from '../../shared/types';
import { img } from '../api';

const LABEL: Record<AccessType, string> = { flatrate: 'Assinatura', rent: 'Aluguel', buy: 'Compra' };

export function Providers({ card }: { card: MovieCard }) {
  return (
    <div className="providers">
      {(Object.keys(LABEL) as AccessType[]).map((a) =>
        card.providers[a].length ? (
          <div key={a} className="prov-row">
            <span className="prov-label">{LABEL[a]}</span>
            {card.providers[a].map((p) =>
              p.logoPath ? <img key={p.id} className="logo" src={img(p.logoPath, 'w92')!} alt={p.name} title={p.name} />
                : <span key={p.id} className="prov-name">{p.name}</span>,
            )}
          </div>
        ) : null,
      )}
    </div>
  );
}

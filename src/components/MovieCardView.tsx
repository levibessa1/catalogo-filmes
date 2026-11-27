import type { AccessType, MovieCard } from '../../shared/types';
import { img } from '../api';
import { formatRating, formatRuntime } from '../format';

const LABEL: Record<AccessType, string> = { flatrate: 'Assinatura', rent: 'Aluguel', buy: 'Compra' };

export function Providers({ card }: { card: MovieCard }) {
  return (
    <div className="providers">
      {(Object.keys(LABEL) as AccessType[]).map((a) =>
        card.providers[a].length ? (
          <div key={a} className="prov-row">
            <span className="prov-label">{LABEL[a]}:</span>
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

interface Props { card: MovieCard; showHouseBadge: boolean; onOpen: (c: MovieCard) => void }

export function MovieCardView({ card, showHouseBadge, onOpen }: Props) {
  const runtime = formatRuntime(card.runtime);
  const rating = formatRating(card.rating);
  const poster = img(card.posterPath, 'w342');
  return (
    <li>
      <button type="button" className="card" onClick={() => onOpen(card)}>
        {poster ? <img className="poster" src={poster} alt="" loading="lazy" /> : <div className="poster empty">🎬</div>}
        <div className="info">
          <h3>{card.title}{card.year ? ` (${card.year})` : ''}</h3>
          <div className="meta">
            <span>★ {card.voteAverage.toFixed(1)}</span>
            {runtime && <span>{runtime}</span>}
            {rating && <span className="age">{rating}</span>}
            {showHouseBadge && card.isHouse && <span className="badge">🏠 temos</span>}
          </div>
          <Providers card={card} />
        </div>
      </button>
    </li>
  );
}

import type { MovieCard } from '../../shared/types';
import { img } from '../api';
import { formatRating } from '../format';

interface Props { card: MovieCard; showHouseBadge: boolean; onOpen: (c: MovieCard) => void }

export function PosterCard({ card, showHouseBadge, onOpen }: Props) {
  const poster = img(card.posterPath, 'w342');
  const rating = formatRating(card.rating);
  return (
    <button type="button" className="poster-card" aria-label={`${card.title}${card.year ? ` (${card.year})` : ''}`} onClick={() => onOpen(card)}>
      {poster ? <img src={poster} alt="" loading="lazy" /> : <span className="poster-fallback">{card.title}</span>}
      {rating && <span className="tag-age">{card.rating!.value}</span>}
      {showHouseBadge && card.isHouse && <span className="tag-house" title="Temos">🏠</span>}
      <span className="poster-score">★ {card.voteAverage.toFixed(1)}</span>
    </button>
  );
}

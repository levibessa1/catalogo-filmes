import type { MovieCard } from '../../shared/types';
import { img } from '../api';
import { formatRating, formatScore, isPremium } from '../format';
import { IconHome } from './Icons';

interface Props { card: MovieCard; showHouseBadge: boolean; onOpen: (c: MovieCard) => void }

export function PosterCard({ card, showHouseBadge, onOpen }: Props) {
  const poster = img(card.posterPath, 'w342');
  const rating = formatRating(card.rating);
  return (
    <button type="button" className={`poster-card${isPremium(card.voteAverage) ? ' premium' : ''}`} aria-label={`${card.title}${card.year ? ` (${card.year})` : ''}`} onClick={() => onOpen(card)}>
      {poster ? <img src={poster} alt="" loading="lazy" /> : <span className="poster-fallback">{card.title}</span>}
      {rating && <span className="tag-age">{card.rating!.value}</span>}
      {showHouseBadge && card.isHouse && <span className="tag-house" role="img" aria-label="Temos"><IconHome /></span>}
      <span className="poster-score">★ {formatScore(card.voteAverage)}</span>
    </button>
  );
}

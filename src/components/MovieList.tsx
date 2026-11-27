import type { MovieCard } from '../../shared/types';
import { MovieCardView } from './MovieCardView';

interface Props { movies: MovieCard[]; showHouseBadge: boolean; onOpen: (c: MovieCard) => void }

export function MovieList({ movies, showHouseBadge, onOpen }: Props) {
  return (
    <ul className="list">
      {movies.map((m) => <MovieCardView key={m.id} card={m} showHouseBadge={showHouseBadge} onOpen={onOpen} />)}
    </ul>
  );
}

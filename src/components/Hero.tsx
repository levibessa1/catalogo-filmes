import type { MovieCard, MovieDetail } from '../../shared/types';
import { img } from '../api';
import { formatRating, formatRuntime, formatScore } from '../format';
import { IconInfo, IconPlay, IconShuffle } from './Icons';

interface Props {
  movie: MovieCard | null;
  detail: MovieDetail | null;
  onOpen: (c: MovieCard) => void;
  onShuffle: () => void;
  shuffleDisabled: boolean;
}

export function Hero({ movie, detail, onOpen, onShuffle, shuffleDisabled }: Props) {
  const bg = movie ? img(movie.backdropPath, 'w1280') ?? img(movie.posterPath, 'w342') : null;
  return (
    <section className="hero" aria-label="Destaque" style={bg ? { backgroundImage: `url(${bg})` } : undefined}>
      <div className="hero-shade" />
      <div className="hero-body">
        {movie ? (
          <>
            <span className="hero-label">Sugestão para hoje</span>
            <h2 className="hero-title">{movie.title}</h2>
            <div className="hero-meta">
              <span className="score">★ {formatScore(movie.voteAverage)}</span>
              {movie.year && <span>{movie.year}</span>}
              {formatRuntime(movie.runtime) && <span>{formatRuntime(movie.runtime)}</span>}
              {formatRating(movie.rating) && <span className="age">{formatRating(movie.rating)}</span>}
            </div>
            {detail?.overview && <p className="hero-overview">{detail.overview}</p>}
          </>
        ) : (
          <div className="hero-placeholder" aria-hidden="true" />
        )}
        <div className="hero-actions">
          {detail?.trailerUrl && (
            <a className="btn-primary" href={detail.trailerUrl} target="_blank" rel="noreferrer"><IconPlay /> Trailer</a>
          )}
          <button type="button" className="btn-secondary" disabled={!movie} onClick={() => movie && onOpen(movie)}><IconInfo /> Mais informações</button>
          <button type="button" className="btn-secondary" disabled={shuffleDisabled} onClick={onShuffle}><IconShuffle /> Outra sugestão</button>
        </div>
      </div>
    </section>
  );
}

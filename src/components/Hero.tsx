import type { MovieCard, MovieDetail } from '../../shared/types';
import { img } from '../api';
import { formatRating, formatRuntime, formatScore } from '../format';
import { IconChevronLeft, IconChevronRight, IconInfo, IconPlay, IconShuffle } from './Icons';
import { Screen } from './Screen';

interface Props {
  movie: MovieCard | null;
  detail: MovieDetail | null;
  onOpen: (c: MovieCard) => void;
  onShuffle: () => void;
  shuffleDisabled: boolean;
  onPrev: () => void;
  onNext: () => void;
  /** Há 2 ou mais filmes na lista do destaque. */
  canNavigate: boolean;
  /** Posição do destaque na lista (0-based), para anunciar a leitores de tela. */
  position?: { index: number; total: number } | null;
  /** 'palco' (Família): imagem de fundo com cortinas. 'sala' (Casal): telão, facho e poltronas. */
  variant: 'palco' | 'sala';
  /** Todas as fileiras chegaram e não há filme nenhum: nada a esperar. */
  empty: boolean;
}

export function Hero({ movie, detail, onOpen, onShuffle, shuffleDisabled, onPrev, onNext, canNavigate, position, variant, empty }: Props) {
  const meta = movie && (
    <div className="hero-meta">
      <span className="score">★ {formatScore(movie.voteAverage)}</span>
      {movie.year && <span>{movie.year}</span>}
      {formatRuntime(movie.runtime) && <span>{formatRuntime(movie.runtime)}</span>}
      {formatRating(movie.rating) && <span className="age">{formatRating(movie.rating)}</span>}
    </div>
  );
  const overview = detail?.overview && <p className="hero-overview">{detail.overview}</p>;
  const actions = (
    <div className="hero-actions">
      {detail?.trailerUrl && (
        <a className="btn-primary" href={detail.trailerUrl} target="_blank" rel="noreferrer"><IconPlay /> Trailer</a>
      )}
      <button type="button" className="btn-secondary" disabled={!movie} onClick={() => movie && onOpen(movie)}><IconInfo /> Mais informações</button>
      <button type="button" className="btn-secondary" disabled={shuffleDisabled} onClick={onShuffle}><IconShuffle /> Outra sugestão</button>
    </div>
  );

  const arrows = canNavigate && (
    <>
      <button type="button" className="hero-arrow prev" aria-label="Destaque anterior" onClick={onPrev}><IconChevronLeft /></button>
      <button type="button" className="hero-arrow next" aria-label="Próximo destaque" onClick={onNext}><IconChevronRight /></button>
    </>
  );

  const live = (
    <p className="sr-only" aria-live="polite">
      {movie && position ? `Destaque ${position.index + 1} de ${position.total}: ${movie.title}` : ''}
    </p>
  );

  if (variant === 'sala') {
    const src = movie ? img(movie.backdropPath, 'w1280') ?? img(movie.posterPath, 'w780') : null;
    return (
      <section className="hero sala" aria-label="Destaque">
        <Screen src={src} title={movie?.title} loading={!movie && !empty}
          onActivate={movie ? () => onOpen(movie) : undefined} />
        {arrows}
        {live}
        <div className="hero-body">
          {movie && <span className="hero-label">Sugestão para hoje</span>}
          {meta}
          {overview}
          {actions}
        </div>
        <div className="poltronas" aria-hidden="true" />
      </section>
    );
  }

  const bg = movie ? img(movie.backdropPath, 'w1280') ?? img(movie.posterPath, 'w342') : null;
  return (
    <section className="hero" aria-label="Destaque" style={bg ? { backgroundImage: `url(${bg})` } : undefined}>
      <div className="hero-shade" />
      {arrows}
      {live}
      <div className="hero-body">
        {movie ? (
          <>
            <span className="hero-label">Sugestão para hoje</span>
            <h2 className="hero-title">{movie.title}</h2>
            {meta}
            {overview}
          </>
        ) : (
          <div className="hero-placeholder" aria-hidden="true" />
        )}
        {actions}
      </div>
    </section>
  );
}

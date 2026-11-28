import { useEffect, useState } from 'react';
import type { MovieCard, MovieDetail } from '../../shared/types';
import { fetchMovie, img } from '../api';
import { formatRating, formatRuntime, formatScore } from '../format';
import { IconPlay } from './Icons';
import { Providers } from './Providers';
import { Screen } from './Screen';

interface Props {
  card: MovieCard;
  houseIds: number[];
  onClose: () => void;
  favorite: { active: boolean; disabled: boolean; label: string; onToggle: () => void };
  /** 'sala' (Casal): a imagem do topo vira o telão. */
  variant: 'palco' | 'sala';
}

export function MovieDetailSheet({ card, houseIds, onClose, favorite, variant }: Props) {
  const [detail, setDetail] = useState<MovieDetail | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchMovie(card.id, houseIds).then((d) => alive && setDetail(d)).catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, [card.id, houseIds]);

  const m = detail ?? card;
  // Favorito stale chega com nota 0 (cópia guardada, sem TMDB): melhor omitir que mostrar "0.0".
  const showScore = m.voteAverage > 0 && !(!detail && (card as { stale?: boolean }).stale);
  const backdrop = img(m.backdropPath, 'w780') ?? img(m.posterPath, 'w500');
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet detail" role="dialog" aria-modal="true" aria-label={m.title} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="close" aria-label="Fechar" onClick={onClose}>✕</button>
        {backdrop && (variant === 'sala'
          ? <div className="detail-hero"><Screen src={backdrop} loading={!detail && !failed} /></div>
          : <div className="detail-hero" style={{ backgroundImage: `url(${backdrop})` }} />)}
        <h2>{m.title}{m.year ? ` (${m.year})` : ''}</h2>
        <div className="meta">
          {showScore && <span>★ {formatScore(m.voteAverage)}</span>}
          {formatRuntime(m.runtime) && <span>{formatRuntime(m.runtime)}</span>}
          {formatRating(m.rating) && <span className="age">{formatRating(m.rating)}</span>}
        </div>
        {detail && detail.genres.length > 0 && <p className="genres">{detail.genres.join(' · ')}</p>}
        {detail ? <p>{detail.overview || 'Sem sinopse.'}</p> : failed ? <p>Não deu para carregar os detalhes.</p> : <p>Carregando…</p>}
        <Providers card={m} />
        <div className="links">
          {detail?.trailerUrl && <a className="btn-primary" href={detail.trailerUrl} target="_blank" rel="noreferrer"><IconPlay /> Trailer</a>}
          <button type="button" className="btn-fav" aria-pressed={favorite.active} disabled={favorite.disabled} onClick={favorite.onToggle}>
            {favorite.label}
          </button>
          {detail?.justWatchUrl && <a href={detail.justWatchUrl} target="_blank" rel="noreferrer">Onde assistir</a>}
          {detail && <a href={detail.tmdbUrl} target="_blank" rel="noreferrer">Ver no TMDB</a>}
        </div>
      </div>
    </div>
  );
}

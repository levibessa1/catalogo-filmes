import { useEffect, useRef, useState } from 'react';
import type { Genre } from '../../shared/genres';
import type { Filters, MovieCard } from '../../shared/types';
import { fetchDiscover } from '../api';
import { PosterCard } from './PosterCard';

interface Props {
  genre: Genre;
  filters: Filters;
  onOpen: (c: MovieCard) => void;
}

type State = 'loading' | 'ready' | 'error';

export function GenreGrid({ genre, filters, onOpen }: Props) {
  const [state, setState] = useState<State>('loading');
  const [movies, setMovies] = useState<MovieCard[]>([]);
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true; // StrictMode desmonta e remonta
    return () => { mounted.current = false; };
  }, []);
  const gridFilters = { ...filters, genreIds: [genre.id] };

  useEffect(() => {
    let alive = true;
    setState('loading');
    fetchDiscover(gridFilters, 1)
      .then((r) => {
        if (!alive) return;
        setMovies(r.results);
        setNextPage(r.nextPage);
        setState('ready');
      })
      .catch(() => alive && setState('error'));
    return () => { alive = false; };
    // O App remonta a grade quando os filtros ou o gênero mudam.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const loadMore = () => {
    if (nextPage === null) return;
    setLoadingMore(true);
    fetchDiscover(gridFilters, nextPage)
      .then((r) => {
        if (!mounted.current) return;
        const seen = new Set(movies.map((m) => m.id));
        setMovies([...movies, ...r.results.filter((m) => !seen.has(m.id))]);
        setNextPage(r.nextPage);
      })
      .catch(() => undefined)
      .finally(() => mounted.current && setLoadingMore(false));
  };

  return (
    <section className="genre-grid" aria-label={genre.name} aria-busy={state === 'loading'}>
      <h2>{genre.name}</h2>
      {state === 'error' ? (
        <p className="status">
          Não deu para carregar {genre.name}.{' '}
          <button type="button" className="link-btn" onClick={() => setAttempt((n) => n + 1)}>Tentar de novo</button>
        </p>
      ) : state === 'ready' && movies.length === 0 ? (
        <p className="status">
          Nenhum filme de {genre.name} com esses filtros.
          {filters.soNossos ? ' Desligue “Só os nossos” para ver aluguel e compra.' : ' Tente baixar a nota mínima em Configurações.'}
        </p>
      ) : (
        <div className="grid">
          {state === 'loading'
            ? Array.from({ length: 12 }, (_, i) => <div key={i} className="poster-card skeleton" />)
            : movies.map((m) => <PosterCard key={m.id} card={m} showHouseBadge={!filters.soNossos} onOpen={onOpen} />)}
        </div>
      )}
      {state === 'ready' && nextPage !== null && (
        <button type="button" className="more-btn" disabled={loadingMore} onClick={loadMore}>
          {loadingMore ? 'Carregando…' : 'Ver mais'}
        </button>
      )}
    </section>
  );
}

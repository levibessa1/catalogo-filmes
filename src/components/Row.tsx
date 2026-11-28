import { useEffect, useRef, useState } from 'react';
import type { RowDef } from '../../shared/rows';
import type { Filters, MovieCard } from '../../shared/types';
import { fetchDiscover } from '../api';
import { PosterCard } from './PosterCard';

interface Props {
  def: RowDef;
  filters: Filters;
  eager: boolean;
  onLoaded: (key: string, movies: MovieCard[]) => void;
  onOpen: (c: MovieCard) => void;
}

type State = 'idle' | 'loading' | 'ready' | 'hidden';

export function Row({ def, filters, eager, onLoaded, onOpen }: Props) {
  const [state, setState] = useState<State>('idle');
  const [movies, setMovies] = useState<MovieCard[]>([]);
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [visible, setVisible] = useState(eager);
  const ref = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true; // StrictMode desmonta e remonta
    return () => { mounted.current = false; };
  }, []);
  const rowFilters = { ...filters, genreIds: def.genreId === null ? [] : [def.genreId] };

  // Carrega só quando a fileira chega perto da tela.
  useEffect(() => {
    if (visible) return;
    if (typeof IntersectionObserver === 'undefined') { setVisible(true); return; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setVisible(true); io.disconnect(); }
    }, { rootMargin: '300px' });
    if (ref.current) io.observe(ref.current);
    return () => io.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    setState('loading');
    fetchDiscover(rowFilters, 1)
      .then((r) => {
        if (!alive) return;
        setMovies(r.results);
        setNextPage(r.nextPage);
        setState(r.results.length ? 'ready' : 'hidden');
        onLoaded(def.key, r.results);
      })
      .catch(() => {
        if (!alive) return;
        setState('hidden');
        onLoaded(def.key, []);
      });
    return () => { alive = false; };
    // O App remonta a fileira quando os filtros mudam.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const loadMore = () => {
    if (nextPage === null) return;
    setLoadingMore(true);
    fetchDiscover(rowFilters, nextPage)
      .then((r) => {
        if (!mounted.current) return; // fileira de um filtro antigo
        const seen = new Set(movies.map((m) => m.id));
        const merged = [...movies, ...r.results.filter((m) => !seen.has(m.id))];
        setMovies(merged);
        setNextPage(r.nextPage);
        onLoaded(def.key, merged);
      })
      .catch(() => undefined)
      .finally(() => mounted.current && setLoadingMore(false));
  };

  const scroll = (dir: 1 | -1) => {
    const el = track.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: 'smooth' });
  };

  if (state === 'hidden') return null;

  return (
    <section className={def.key === 'top' ? 'row pelicula' : 'row'} aria-label={def.title} ref={ref}>
      <h2 className="row-title">{def.title}</h2>
      <div className="row-wrap">
        <button type="button" className="row-arrow left" aria-hidden="true" tabIndex={-1} onClick={() => scroll(-1)}>‹</button>
        <div className="row-track" ref={track}>
          {state !== 'ready'
            ? Array.from({ length: 6 }, (_, i) => <div key={i} className="poster-card skeleton" />)
            : movies.map((m) => <PosterCard key={m.id} card={m} showHouseBadge={!filters.soNossos} onOpen={onOpen} />)}
          {state === 'ready' && nextPage !== null && (
            <button type="button" className="poster-card more-card" disabled={loadingMore} onClick={loadMore}>
              {loadingMore ? 'Carregando…' : 'Ver mais'}
            </button>
          )}
        </div>
        <button type="button" className="row-arrow right" aria-hidden="true" tabIndex={-1} onClick={() => scroll(1)}>›</button>
      </div>
    </section>
  );
}

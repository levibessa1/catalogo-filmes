import { useEffect, useRef, useState } from 'react';
import type { Filters, MovieCard } from '../../shared/types';
import { img, searchMovies } from '../api';
import { whereToWatch } from '../format';
import type { FavoritesState } from '../useFavorites';

interface Props { filters: Filters; fav: FavoritesState; onOpen: (c: MovieCard) => void }

const DEBOUNCE_MS = 400;

export function FavoritesScreen({ filters, fav, onOpen }: Props) {
  const casal = filters.mode === 'casal';
  const profile = casal ? 'Casal' : 'Família';
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<MovieCard[] | null>(null);
  const [searchError, setSearchError] = useState(false);
  const seq = useRef(0);
  const q = query.trim();
  const searching = q.length >= 2;

  useEffect(() => {
    const id = ++seq.current;
    setSearchError(false);
    if (!searching) { setResults(null); return; }
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      searchMovies(filters, q, ctrl.signal).then(
        (res) => { if (id === seq.current) setResults(res.results); },
        (e) => {
          if (id !== seq.current || (e as { name?: string })?.name === 'AbortError') return;
          setResults(null);
          setSearchError(true);
        },
      );
    }, DEBOUNCE_MS);
    return () => { clearTimeout(timer); ctrl.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, searching, filters.mode, filters.familyAgeLimit, filters.houseProviderIds.join(',')]);

  const count = fav.items.length;
  const heart = (c: MovieCard) => {
    const on = fav.isFavorite(c.id);
    return (
      <button type="button" className="heart" aria-label={`${on ? 'Remover' : 'Guardar'} ${c.title}`} aria-pressed={on}
        disabled={!fav.writable} onClick={() => fav.toggle(c)}>{on ? '♥' : '♡'}</button>
    );
  };

  return (
    <section className="favorites" aria-label="Favoritos">
      <h1 className="fav-title">{casal ? 'Os que nos marcaram' : 'Para rever'}</h1>
      {!fav.loading && !fav.error && <p className="fav-count">{count === 1 ? '1 filme' : `${count} filmes`} · {profile}</p>}
      {!fav.writable && <p className="status">Favoritos só para ver: o código da casa não está configurado no servidor.</p>}
      {fav.notice && (
        <p className="status notice" role="status">
          {fav.notice} <button type="button" className="link-btn" onClick={fav.dismissNotice}>Dispensar</button>
        </p>
      )}
      <input type="search" className="search-box" placeholder="🔍 Adicionar um filme pelo nome…" aria-label="Buscar filme pelo nome"
        value={query} onChange={(e) => setQuery(e.target.value)} />

      {searching ? (
        <>
          {!results && !searchError && <p className="status" role="status">Buscando…</p>}
          {searchError && <p className="status">Não deu para buscar agora. Tente de novo.</p>}
          {results && results.length === 0 && <p className="status">Nenhum filme encontrado.</p>}
          {results && results.length > 0 && (
            <ul className="fav-grid" aria-label="Resultados da busca">
              {results.map((c) => (
                <li key={c.id} className="fav-item">
                  <button type="button" className="fav-poster" aria-label={`Detalhes de ${c.title}`} onClick={() => onOpen(c)}>
                    {c.posterPath ? <img src={img(c.posterPath, 'w342')!} alt="" loading="lazy" /> : <span className="poster-fallback">{c.title}</span>}
                  </button>
                  <div className="fav-caption">
                    <span className="fav-name">{c.title}</span>
                    {c.year && <span className="fav-sub">{c.year}</span>}
                    {heart(c)}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <>
          {fav.loading && <p className="status">Carregando…</p>}
          {fav.error && (
            <p className="status">{fav.error} <button type="button" className="link-btn" onClick={fav.reload}>Tentar de novo</button></p>
          )}
          {!fav.loading && !fav.error && count === 0 && (
            <p className="status">Nenhum filme guardado ainda. Busque pelo nome ou toque em ♡ nos detalhes de um filme.</p>
          )}
          {count > 0 && (
            <ul className="fav-grid" aria-label="Favoritos">
              {fav.items.map((c) => (
                <li key={c.id} className="fav-item">
                  <button type="button" className="fav-poster" aria-label={c.title} onClick={() => onOpen(c)}>
                    {c.posterPath ? <img src={img(c.posterPath, 'w342')!} alt="" loading="lazy" /> : <span className="poster-fallback">{c.title}</span>}
                  </button>
                  <div className="fav-caption">
                    <span className="fav-name">{c.title}</span>
                    <span className="fav-sub">{whereToWatch(c, filters.houseProviderIds)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

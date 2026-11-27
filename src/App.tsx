import { useCallback, useEffect, useRef, useState } from 'react';
import type { Filters, Meta, MovieCard } from '../shared/types';
import { fetchDiscover, fetchMeta } from './api';
import { FilterBar } from './components/FilterBar';
import { Footer } from './components/Footer';
import { MovieDetailSheet } from './components/MovieDetailSheet';
import { MovieList } from './components/MovieList';
import { RandomPick } from './components/RandomPick';
import { SettingsPanel } from './components/SettingsPanel';
import { pickRandom } from './random';
import { loadSettings, saveSettings } from './settings';
import './styles.css';

type Status = 'loading' | 'ready' | 'error';

export default function App() {
  const [filters, setFilters] = useState<Filters>(loadSettings);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [movies, setMovies] = useState<MovieCard[]>([]);
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [loadingMore, setLoadingMore] = useState(false);
  const [open, setOpen] = useState<MovieCard | null>(null);
  const [pick, setPick] = useState<MovieCard | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const requestId = useRef(0);

  useEffect(() => { fetchMeta().then(setMeta).catch(() => setMeta(null)); }, []);

  const load = useCallback((f: Filters) => {
    const id = ++requestId.current;
    setStatus('loading');
    setPick(null);
    fetchDiscover(f, 1)
      .then((r) => {
        if (id !== requestId.current) return; // resposta de filtro antigo
        setMovies(r.results);
        setNextPage(r.nextPage);
        setStatus('ready');
      })
      .catch(() => id === requestId.current && setStatus('error'));
  }, []);

  useEffect(() => { load(filters); }, [filters, load]);

  const change = (f: Filters) => { saveSettings(f); setFilters(f); };

  const loadMore = () => {
    if (nextPage === null) return;
    const id = requestId.current;
    setLoadingMore(true);
    fetchDiscover(filters, nextPage)
      .then((r) => {
        if (id !== requestId.current) return;
        setMovies((prev) => {
          const seen = new Set(prev.map((m) => m.id));
          return [...prev, ...r.results.filter((m) => !seen.has(m.id))];
        });
        setNextPage(r.nextPage);
      })
      .catch(() => undefined)
      .finally(() => setLoadingMore(false));
  };

  const showHouseBadge = !filters.soNossos;

  return (
    <div className="app">
      <header>
        <h1>🍿 O que vamos ver?</h1>
        <FilterBar filters={filters} meta={meta} onChange={change} onOpenSettings={() => setSettingsOpen(true)} />
      </header>

      <main>
        <RandomPick
          pick={pick}
          disabled={status !== 'ready' || movies.length === 0}
          showHouseBadge={showHouseBadge}
          onPick={() => setPick(pickRandom(movies))}
          onOpen={setOpen}
          onClose={() => setPick(null)}
        />

        {status === 'loading' && <p className="status">Procurando filmes…</p>}
        {status === 'error' && (
          <div className="status">
            <p>Não deu para carregar os filmes.</p>
            <button type="button" className="secondary" onClick={() => load(filters)}>Tentar de novo</button>
          </div>
        )}
        {status === 'ready' && movies.length === 0 && (nextPage === null ? (
          <p className="status">Nenhum filme com esses filtros. Tente baixar a nota mínima ou tirar gêneros.</p>
        ) : (
          // O servidor varreu algumas páginas sem achar nada, mas ainda há mais para procurar.
          <div className="status">
            <p>Ainda não achei filmes com esses filtros entre os mais bem avaliados.</p>
            <button type="button" className="secondary" disabled={loadingMore} onClick={loadMore}>
              {loadingMore ? 'Procurando…' : 'Continuar procurando'}
            </button>
          </div>
        ))}
        {status === 'ready' && movies.length > 0 && (
          <>
            <MovieList movies={movies} showHouseBadge={showHouseBadge} onOpen={setOpen} />
            {nextPage !== null && (
              <button type="button" className="secondary more" disabled={loadingMore} onClick={loadMore}>
                {loadingMore ? 'Carregando…' : 'Carregar mais'}
              </button>
            )}
          </>
        )}
      </main>

      <Footer />

      {open && <MovieDetailSheet card={open} houseIds={filters.houseProviderIds} onClose={() => setOpen(null)} />}
      {settingsOpen && (
        <SettingsPanel filters={filters} meta={meta} onChange={change} onClose={() => setSettingsOpen(false)} />
      )}
    </div>
  );
}

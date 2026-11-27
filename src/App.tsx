import { useCallback, useEffect, useMemo, useState } from 'react';
import { filtersToQuery } from '../shared/filters';
import { rowsFor } from '../shared/rows';
import type { Filters, Meta, Mode, MovieCard, MovieDetail } from '../shared/types';
import { fetchMeta, fetchMovie } from './api';
import { FiltersPanel } from './components/FiltersPanel';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { MovieDetailSheet } from './components/MovieDetailSheet';
import { ProfileGate } from './components/ProfileGate';
import { Row } from './components/Row';
import { SettingsPanel } from './components/SettingsPanel';
import { pickRandom } from './random';
import { loadSettings, saveSettings } from './settings';
import './styles.css';

const EAGER_ROWS = 3;

export default function App() {
  const [filters, setFilters] = useState<Filters>(loadSettings);
  const [profileChosen, setProfileChosen] = useState(false);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [loaded, setLoaded] = useState<Record<string, MovieCard[]>>({});
  const [hero, setHero] = useState<MovieCard | null>(null);
  const [heroDetail, setHeroDetail] = useState<MovieDetail | null>(null);
  const [open, setOpen] = useState<MovieCard | null>(null);
  const [panel, setPanel] = useState<'filters' | 'settings' | null>(null);

  useEffect(() => { fetchMeta().then(setMeta).catch(() => setMeta(null)); }, []);

  const rows = rowsFor(filters.mode);
  const generation = filtersToQuery(filters).toString(); // muda => fileiras remontam

  const change = (f: Filters) => {
    saveSettings(f);
    setFilters(f);
    setLoaded({});
    setHero(null);
  };

  const chooseProfile = (mode: Mode) => {
    change({ ...filters, mode });
    setProfileChosen(true);
    window.scrollTo?.(0, 0);
  };

  const onLoaded = useCallback((key: string, movies: MovieCard[]) => {
    setLoaded((prev) => ({ ...prev, [key]: movies }));
    // Destaque inicial: sorteio entre os 10 primeiros de "Os mais bem avaliados".
    if (key === 'top' && movies.length) setHero((h) => h ?? pickRandom(movies.slice(0, 10)));
  }, []);

  const allMovies = useMemo(() => {
    const seen = new Map<number, MovieCard>();
    Object.values(loaded).flat().forEach((m) => seen.set(m.id, m));
    return [...seen.values()];
  }, [loaded]);

  // Hero sem "Os mais bem avaliados" (ex.: fileira vazia): usa o primeiro filme disponível.
  const heroMovie = hero ?? allMovies[0] ?? null;

  useEffect(() => {
    setHeroDetail(null);
    if (!heroMovie) return;
    let alive = true;
    fetchMovie(heroMovie.id, filters.houseProviderIds).then((d) => alive && setHeroDetail(d)).catch(() => undefined);
    return () => { alive = false; };
  }, [heroMovie?.id, filters.houseProviderIds]); // eslint-disable-line react-hooks/exhaustive-deps

  const allSettled = rows.every((r) => r.key in loaded);
  const empty = allSettled && allMovies.length === 0;

  if (!profileChosen) return <ProfileGate onChoose={chooseProfile} />;

  return (
    <div className="app">
      <Header
        filters={filters}
        onChange={change}
        onSwitchProfile={() => setProfileChosen(false)}
        onOpenFilters={() => setPanel('filters')}
        onOpenSettings={() => setPanel('settings')}
      />

      <Hero
        movie={heroMovie}
        detail={heroDetail && heroDetail.id === heroMovie?.id ? heroDetail : null}
        onOpen={setOpen}
        onShuffle={() => setHero(pickRandom(allMovies))}
        shuffleDisabled={allMovies.length === 0}
      />

      <main className="rows" key={generation}>
        {empty && <p className="status">Nenhum filme com esses filtros. Tente baixar a nota mínima em ⚙️ ou ligar mais serviços.</p>}
        {rows.map((def, i) => (
          <Row key={def.key} def={def} filters={filters} eager={i < EAGER_ROWS} onLoaded={onLoaded} onOpen={setOpen} />
        ))}
      </main>

      <Footer />

      {open && <MovieDetailSheet card={open} houseIds={filters.houseProviderIds} onClose={() => setOpen(null)} />}
      {panel === 'filters' && <FiltersPanel filters={filters} meta={meta} onChange={change} onClose={() => setPanel(null)} />}
      {panel === 'settings' && <SettingsPanel filters={filters} meta={meta} onChange={change} onClose={() => setPanel(null)} />}
    </div>
  );
}

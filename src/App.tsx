import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { filtersToQuery } from '../shared/filters';
import { genresFor } from '../shared/genres';
import { rowsFor } from '../shared/rows';
import type { Filters, Meta, Mode, MovieCard, MovieDetail } from '../shared/types';
import { fetchHeroList, fetchMeta, fetchMovie } from './api';
import { BottomNav, type View } from './components/BottomNav';
import { FavoritesScreen } from './components/FavoritesScreen';
import { FiltersPanel } from './components/FiltersPanel';
import { Footer } from './components/Footer';
import { GenreBar } from './components/GenreBar';
import { GenreGrid } from './components/GenreGrid';
import { Header } from './components/Header';
import { HouseCodeDialog } from './components/HouseCodeDialog';
import { Hero } from './components/Hero';
import { MovieDetailSheet } from './components/MovieDetailSheet';
import { ProfileGate } from './components/ProfileGate';
import { Row } from './components/Row';
import { SettingsPanel } from './components/SettingsPanel';
import { pickQuote } from './quotes';
import { pickRandom } from './random';
import { loadSettings, saveSettings } from './settings';
import { useFavorites } from './useFavorites';
import './styles.css';

const EAGER_ROWS = 3;

/** Topo do conteúdo (px) a partir do qual a barra de gêneros já está grudada sob o cabeçalho. */
const stuckContentTop = () => {
  const h = (sel: string) => document.querySelector(sel)?.getBoundingClientRect().height || 0;
  return h('.topbar') + h('.genre-bar') + 1; // +1: arredondamento de subpixel
};

export default function App() {
  const [filters, setFilters] = useState<Filters>(loadSettings);
  const [profileChosen, setProfileChosen] = useState(false);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [loaded, setLoaded] = useState<Record<string, MovieCard[]>>({});
  const [hero, setHero] = useState<MovieCard | null>(null);
  const [recent, setRecent] = useState<MovieCard[] | null>(null); // null = ainda não chegou
  const [heroDetail, setHeroDetail] = useState<MovieDetail | null>(null);
  const [open, setOpen] = useState<MovieCard | null>(null);
  const [view, setView] = useState<View>('descobrir');
  const [genreId, setGenreId] = useState<number | null>(null);
  const [panel, setPanel] = useState<'filters' | 'settings' | null>(null);
  const [quote] = useState(() => pickQuote()); // uma frase por visita

  const fav = useFavorites(filters);
  const contentRef = useRef<HTMLDivElement>(null);
  const scrollToContent = useRef(false);

  useEffect(() => { fetchMeta().then(setMeta).catch(() => setMeta(null)); }, []);

  const rows = rowsFor(filters.mode);
  const generation = filtersToQuery(filters).toString(); // muda => fileiras remontam

  const change = (f: Filters) => {
    saveSettings(f);
    setFilters(f);
    setLoaded({});
    setHero(null);
    setRecent(null);
    setGenreId(null);
  };

  // Trocar de gênero com a página rolada: leva o topo do conteúdo para logo abaixo da barra grudada.
  const onSelectGenre = (id: number | null) => {
    const top = contentRef.current?.getBoundingClientRect().top ?? Infinity;
    scrollToContent.current = top <= stuckContentTop();
    setGenreId(id);
  };

  useEffect(() => {
    if (!scrollToContent.current) return;
    scrollToContent.current = false;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    contentRef.current?.scrollIntoView?.({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }, [genreId]);

  const chooseProfile = (mode: Mode) => {
    change({ ...filters, mode });
    setProfileChosen(true);
    setView('descobrir');
    window.scrollTo?.(0, 0);
  };

  const onLoaded = useCallback((key: string, movies: MovieCard[]) => {
    setLoaded((prev) => ({ ...prev, [key]: movies }));
  }, []);

  // Lista do destaque: os mais bem avaliados do ano. Falha ou vazia => cai nos "mais bem avaliados" das fileiras.
  useEffect(() => {
    if (!profileChosen) return;
    let alive = true;
    fetchHeroList(filters)
      .then((r) => alive && setRecent(r.results))
      .catch(() => alive && setRecent([]));
    return () => { alive = false; };
  }, [generation, profileChosen]); // eslint-disable-line react-hooks/exhaustive-deps

  const heroList = useMemo(
    () => (recent === null ? [] : recent.length ? recent : loaded.top ?? []),
    [recent, loaded.top],
  );
  const heroListReady = recent !== null && (recent.length > 0 || 'top' in loaded);

  // Destaque inicial: sorteio entre os 10 primeiros da lista.
  useEffect(() => {
    if (heroList.length) setHero((h) => h ?? pickRandom(heroList.slice(0, 10)));
  }, [heroList]);

  const allMovies = useMemo(() => {
    const seen = new Map<number, MovieCard>();
    Object.values(loaded).flat().forEach((m) => seen.set(m.id, m));
    return [...seen.values()];
  }, [loaded]);

  // Hero sem "Os mais bem avaliados" (ex.: fileira vazia): usa o primeiro filme disponível.
  const heroMovie = hero ?? (heroListReady ? allMovies[0] : null) ?? null;

  const heroPos = heroList.findIndex((m) => m.id === heroMovie?.id);

  const stepHero = (delta: number) => {
    const n = heroList.length;
    if (n < 2) return;
    const i = heroList.findIndex((m) => m.id === heroMovie?.id);
    // Destaque fora da lista: "próximo" vai ao primeiro, "anterior" ao último.
    setHero(heroList[i < 0 ? (delta > 0 ? 0 : n - 1) : (i + delta + n) % n]);
  };

  useEffect(() => {
    setHeroDetail(null);
    if (!heroMovie) return;
    let alive = true;
    fetchMovie(heroMovie.id, filters.houseProviderIds).then((d) => alive && setHeroDetail(d)).catch(() => undefined);
    return () => { alive = false; };
  }, [heroMovie?.id, filters.houseProviderIds]); // eslint-disable-line react-hooks/exhaustive-deps

  const genres = genresFor(filters.mode);
  const genre = genres.find((g) => g.id === genreId) ?? null;

  const allSettled = rows.every((r) => r.key in loaded);
  const empty = allSettled && allMovies.length === 0 && heroList.length === 0;

  if (!profileChosen) return <ProfileGate onChoose={chooseProfile} />;

  return (
    <div className="app" data-perfil={filters.mode}>
      <Header
        filters={filters}
        onChange={change}
        onSwitchProfile={() => setProfileChosen(false)}
        onOpenFilters={() => setPanel('filters')}
        onOpenSettings={() => setPanel('settings')}
        showFilters={view === 'descobrir'}
        quote={quote}
      />

      <div hidden={view === 'favoritos'}>

      <Hero
        movie={heroMovie}
        detail={heroDetail && heroDetail.id === heroMovie?.id ? heroDetail : null}
        onOpen={setOpen}
        onShuffle={() => setHero(pickRandom(heroList.length ? heroList : allMovies))}
        shuffleDisabled={!heroListReady || (allMovies.length === 0 && heroList.length === 0)}
        onPrev={() => stepHero(-1)}
        onNext={() => stepHero(1)}
        canNavigate={heroList.length >= 2}
        position={heroPos >= 0 && heroList.length >= 2 ? { index: heroPos, total: heroList.length } : null}
        variant={filters.mode === 'casal' ? 'sala' : 'palco'}
        empty={empty}
      />

      <GenreBar genres={genres} selected={genreId} onSelect={onSelectGenre} showIcons={filters.mode === 'familia'} />

      <div ref={contentRef} className="genre-content">

      {genre && <GenreGrid key={`${genreId}-${generation}`} genre={genre} filters={filters} onOpen={setOpen} />}

      <main className="rows" key={generation} hidden={genreId !== null}>
        {empty && <p className="status">Nenhum filme com esses filtros. Tente baixar a nota mínima em Configurações ou ligar mais serviços.</p>}
        {rows.map((def, i) => (
          <Row key={def.key} def={def} filters={filters} eager={i < EAGER_ROWS} onLoaded={onLoaded} onOpen={setOpen} />
        ))}
      </main>
      </div>
      </div>

      {view === 'favoritos' && <FavoritesScreen filters={filters} fav={fav} onOpen={setOpen} />}

      <Footer />
      <BottomNav view={view} onChange={setView} />

      {open && (
        <MovieDetailSheet
          card={open}
          houseIds={filters.houseProviderIds}
          onClose={() => setOpen(null)}
          variant={filters.mode === 'casal' ? 'sala' : 'palco'}
          favorite={{
            active: fav.isFavorite(open.id),
            disabled: !fav.writable,
            label: fav.isFavorite(open.id)
              ? '♥ Nos favoritos'
              : `♡ Guardar nos favoritos ${filters.mode === 'casal' ? 'do Casal' : 'da Família'}`,
            onToggle: () => fav.toggle(open),
          }}
        />
      )}
      {fav.notice && (
        <p className="toast" role="status">
          {fav.notice} <button type="button" className="link-btn" onClick={fav.dismissNotice}>Dispensar</button>
        </p>
      )}
      {fav.needsCode && <HouseCodeDialog wrong={fav.wrongCode} onSubmit={fav.submitCode} onCancel={fav.cancelCode} />}
      {panel === 'filters' && <FiltersPanel filters={filters} meta={meta} onChange={change} onClose={() => setPanel(null)} />}
      {panel === 'settings' && <SettingsPanel filters={filters} meta={meta} onChange={change} onClose={() => setPanel(null)} />}
    </div>
  );
}

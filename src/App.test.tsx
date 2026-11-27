// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import type { MovieCard } from '../shared/types';
import App from './App';

const card = (over: Partial<MovieCard>): MovieCard => ({
  id: 1, title: 'Divertida Mente 2', year: 2024, posterPath: '/a.jpg', backdropPath: '/bk.jpg', voteAverage: 7.6, runtime: 96,
  rating: { value: 'L', source: 'BR' },
  providers: { flatrate: [{ id: 8, name: 'Netflix', logoPath: '/n.png' }], rent: [], buy: [] },
  isHouse: true, ...over,
});

const TOP = [card({}), card({ id: 2, title: 'Paddington 2', backdropPath: null, isHouse: false })];
const ANIM = [card({ id: 3, title: 'Wall-E' })];

/** Respostas por gênero ('' = sem gênero). */
let byGenre: Record<string, { status?: number; results?: MovieCard[]; nextPage?: number | null }>;
let discoverUrls: URL[];

beforeEach(() => {
  localStorage.clear();
  discoverUrls = [];
  byGenre = { '': { results: TOP }, '16': { results: ANIM } };
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://localhost');
    if (url.pathname === '/api/meta') {
      return Response.json({ providers: [{ id: 8, name: 'Netflix', logoPath: null }], genres: [] });
    }
    if (url.pathname.startsWith('/api/movie/')) return Response.json({ error: 'x' }, { status: 502 });
    discoverUrls.push(url);
    const r = byGenre[url.searchParams.get('genres') ?? ''] ?? { results: [] };
    if (r.status) return Response.json({ error: 'x' }, { status: r.status });
    return Response.json({ results: r.results ?? [], nextPage: r.nextPage ?? null });
  }) as typeof fetch;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const enter = async (profile: 'Família' | 'Casal' = 'Família') => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: profile }));
};
const row = (title: string) => screen.getByRole('region', { name: title });

test('abre em "Quem vai assistir?" e Família mostra as fileiras', async () => {
  render(<App />);
  expect(screen.getByText('Quem vai assistir?')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Família' }));
  expect(await screen.findByRole('region', { name: 'Os mais bem avaliados' })).toBeInTheDocument();
  expect(await screen.findByRole('region', { name: 'Animação' })).toBeInTheDocument();
  expect(discoverUrls.some((u) => u.searchParams.get('genres') === '16' && u.searchParams.get('mode') === 'familia')).toBe(true);
});

test('trocar para Casal pelo cabeçalho refaz com mode=casal', async () => {
  byGenre['10749'] = { results: [card({ id: 9, title: 'Antes do Amanhecer' })] };
  await enter();
  await screen.findByRole('region', { name: 'Animação' });
  fireEvent.click(screen.getByRole('button', { name: /Trocar perfil/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Casal' }));
  expect(await screen.findByRole('region', { name: 'Romance' })).toBeInTheDocument();
  expect(discoverUrls.at(-1)?.searchParams.get('mode')).toBe('casal');
});

test('hero mostra um filme dos mais bem avaliados; sem backdrop usa o pôster', async () => {
  byGenre[''] = { results: [card({ id: 2, title: 'Paddington 2', backdropPath: null, posterPath: '/pp.jpg' })] };
  await enter();
  const hero = await screen.findByRole('region', { name: 'Destaque' });
  await waitFor(() => expect(within(hero).getByRole('heading', { name: 'Paddington 2' })).toBeInTheDocument());
  expect(within(hero).getByRole('button', { name: /Mais informações/ })).toBeInTheDocument();
  expect(hero.getAttribute('style')).toContain('w342/pp.jpg');
});

test('fileira com erro some; as outras aparecem', async () => {
  byGenre['16'] = { status: 502 };
  byGenre['10751'] = { results: [card({ id: 5, title: 'Paddington' })] };
  await enter();
  expect(await screen.findByRole('region', { name: 'Família' })).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Animação' })).not.toBeInTheDocument());
});

test('tudo vazio: mensagem e 🎲 desabilitado', async () => {
  byGenre = {};
  await enter();
  expect(await screen.findByText(/Nenhum filme com esses filtros/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Sorteia/ })).toBeDisabled();
});

test('"Ver mais" pede page=2 só daquela fileira', async () => {
  byGenre['16'] = { results: ANIM, nextPage: 2 };
  await enter();
  const anim = await screen.findByRole('region', { name: 'Animação' });
  const before = discoverUrls.length;
  fireEvent.click(within(anim).getByRole('button', { name: 'Ver mais' }));
  await waitFor(() => expect(discoverUrls.length).toBe(before + 1));
  expect(discoverUrls.at(-1)?.searchParams.get('genres')).toBe('16');
  expect(discoverUrls.at(-1)?.searchParams.get('page')).toBe('2');
});

test('desligar "Só os nossos" recarrega com soNossos=0 e mostra 🏠', async () => {
  await enter();
  const top = await screen.findByRole('region', { name: 'Os mais bem avaliados' });
  await within(top).findByRole('button', { name: /Divertida Mente 2/ });
  expect(within(row('Os mais bem avaliados')).queryByText('🏠')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Só os nossos/ }));
  await waitFor(() => expect(discoverUrls.at(-1)?.searchParams.get('soNossos')).toBe('0'));
  await waitFor(() => expect(within(row('Os mais bem avaliados')).getAllByText('🏠')).toHaveLength(1));
});

test('🎲 troca o destaque e "Mais informações" abre os detalhes', async () => {
  await enter();
  await screen.findByRole('region', { name: 'Animação' });
  fireEvent.click(screen.getByRole('button', { name: /Sorteia/ }));
  const hero = screen.getByRole('region', { name: 'Destaque' });
  fireEvent.click(within(hero).getByRole('button', { name: /Mais informações/ }));
  expect(await screen.findByRole('dialog')).toBeInTheDocument();
});

test('rodapé com créditos', async () => {
  await enter();
  expect(screen.getByRole('contentinfo')).toHaveTextContent('Dados: TMDB · Disponibilidade: JustWatch');
});

test('"Ver mais" que responde depois de trocar filtro não contamina a tela nova', async () => {
  let release!: (r: Response) => void;
  byGenre['16'] = { results: ANIM, nextPage: 2 };
  const base = globalThis.fetch;
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    if (url.searchParams.get('page') === '2') return new Promise<Response>((res) => { release = res; });
    return base(input, init);
  }) as typeof fetch;
  await enter();
  const anim = await screen.findByRole('region', { name: 'Animação' });
  fireEvent.click(within(anim).getByRole('button', { name: 'Ver mais' }));
  await waitFor(() => expect(release).toBeDefined());
  byGenre = {}; // depois de trocar o filtro, nada mais tem filmes
  fireEvent.click(screen.getByRole('button', { name: /Só os nossos/ }));
  await screen.findByText(/Nenhum filme com esses filtros/);
  release(Response.json({ results: [card({ id: 77, title: 'Filme Velho' })], nextPage: null }));
  await new Promise((r) => setTimeout(r, 20));
  expect(screen.getByRole('button', { name: /Sorteia/ })).toBeDisabled();
  expect(screen.queryByText('Filme Velho')).not.toBeInTheDocument();
});

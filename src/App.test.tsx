// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import type { MovieCard } from '../shared/types';
import App from './App';

const card = (over: Partial<MovieCard>): MovieCard => ({
  id: 1, title: 'Divertida Mente 2', year: 2024, posterPath: '/a.jpg', backdropPath: '/bk.jpg', voteAverage: 7.6, runtime: 96,
  rating: { value: 'L', source: 'BR' },
  providers: { flatrate: [{ id: 8, name: 'Netflix', logoPath: '/n.png' }], rent: [], buy: [] },
  isHouse: true, ...over,
});

const CARDS = [
  card({}),
  card({ id: 2, title: 'Paddington 2', voteAverage: 7.5, runtime: 103, rating: { value: '14', source: 'US', original: 'PG-13' },
    providers: { flatrate: [], rent: [{ id: 192, name: 'YouTube', logoPath: '/y.png' }], buy: [] }, isHouse: false }),
];

let discoverUrls: URL[] = [];
let discoverStatus = 200;
let discoverResults: MovieCard[] = CARDS;
let discoverNext: number | null = null;

beforeEach(() => {
  localStorage.clear();
  discoverUrls = [];
  discoverStatus = 200;
  discoverResults = CARDS;
  discoverNext = null;
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://localhost');
    if (url.pathname === '/api/meta') {
      return Response.json({ providers: [{ id: 8, name: 'Netflix', logoPath: null }, { id: 192, name: 'YouTube', logoPath: null }], genres: [{ id: 16, name: 'Animação' }] });
    }
    discoverUrls.push(url);
    if (discoverStatus !== 200) return Response.json({ error: 'x' }, { status: discoverStatus });
    return Response.json({ results: discoverResults, nextPage: discoverNext });
  }) as typeof fetch;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

test('mostra a lista com nota, duração e rodapé', async () => {
  render(<App />);
  expect(await screen.findByText(/Divertida Mente 2/)).toBeInTheDocument();
  expect(screen.getByText('★ 7.6')).toBeInTheDocument();
  expect(screen.getByText('1h36')).toBeInTheDocument();
  expect(screen.getByRole('contentinfo')).toHaveTextContent('Dados: TMDB · Disponibilidade: JustWatch');
});

test('trocar para Casal refaz a busca com mode=casal', async () => {
  render(<App />);
  await screen.findByText(/Divertida Mente 2/);
  fireEvent.click(screen.getByRole('button', { name: 'Casal' }));
  await waitFor(() => expect(discoverUrls.at(-1)?.searchParams.get('mode')).toBe('casal'));
});

test('desligar "Só os nossos" mostra tipos de acesso e o selo "temos"', async () => {
  render(<App />);
  await screen.findByText(/Divertida Mente 2/);
  expect(screen.queryByRole('button', { name: 'Aluguel' })).not.toBeInTheDocument();
  expect(screen.queryByText(/temos/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('checkbox', { name: /Só os nossos/ }));
  expect(await screen.findByRole('button', { name: 'Aluguel' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Assinatura' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Compra' })).toBeInTheDocument();
  await waitFor(() => expect(screen.getAllByText(/temos/)).toHaveLength(1));
  await waitFor(() => expect(discoverUrls.at(-1)?.searchParams.get('soNossos')).toBe('0'));
});

test('classificação dos EUA é sinalizada', async () => {
  render(<App />);
  expect(await screen.findByText('14 · classif. EUA')).toBeInTheDocument();
});

test('zero resultados: mensagem e sorteio desabilitado', async () => {
  discoverResults = [];
  render(<App />);
  expect(await screen.findByText(/Nenhum filme com esses filtros/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Sorteia um pra gente/ })).toBeDisabled();
});

test('sorteio mostra um filme em destaque', async () => {
  render(<App />);
  await screen.findByText(/Divertida Mente 2/);
  fireEvent.click(screen.getByRole('button', { name: /Sorteia um pra gente/ }));
  expect(await screen.findByRole('button', { name: /Sortear de novo/ })).toBeInTheDocument();
});

test('erro da API mostra "Tentar de novo" que refaz a chamada', async () => {
  discoverStatus = 502;
  render(<App />);
  const retry = await screen.findByRole('button', { name: 'Tentar de novo' });
  expect(screen.getByText('Não deu para carregar os filmes.')).toBeInTheDocument();
  const before = discoverUrls.length;
  discoverStatus = 200;
  fireEvent.click(retry);
  expect(await screen.findByText(/Divertida Mente 2/)).toBeInTheDocument();
  expect(discoverUrls.length).toBeGreaterThan(before);
});

test('vazio mas com mais páginas: "Continuar procurando" busca a próxima', async () => {
  discoverResults = [];
  discoverNext = 6;
  render(<App />);
  const more = await screen.findByRole('button', { name: 'Continuar procurando' });
  discoverResults = CARDS;
  discoverNext = null;
  fireEvent.click(more);
  expect(await screen.findByText(/Divertida Mente 2/)).toBeInTheDocument();
  expect(discoverUrls.at(-1)?.searchParams.get('page')).toBe('6');
});

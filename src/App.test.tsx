// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, vi } from 'vitest';
import { saveHouseCode } from './houseCode';
import type { MovieCard } from '../shared/types';
import App from './App';
import { QUOTES } from './quotes';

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
let recentList: MovieCard[];
let recentStatus: number;
let recentUrls: URL[];
let favs: MovieCard[];
let writable: boolean;
let searchResults: Record<string, MovieCard[]>;
let searchUrls: URL[];
let writeStatus: number;
let writes: { method: string; code: string | null; url: URL }[];

beforeEach(() => {
  localStorage.clear();
  discoverUrls = [];
  recentList = [];
  recentStatus = 200;
  recentUrls = [];
  favs = [];
  writable = true;
  searchResults = {};
  searchUrls = [];
  writes = [];
  writeStatus = 200;
  byGenre = { '': { results: TOP }, '16': { results: ANIM } };
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    if (url.pathname === '/api/meta') {
      return Response.json({ providers: [{ id: 8, name: 'Netflix', logoPath: null }], genres: [] });
    }
    if (url.pathname.startsWith('/api/favorites')) {
      const method = init?.method ?? 'GET';
      if (method === 'GET') return Response.json({ results: favs.map((c) => ({ ...c, addedAt: '2026-01-01T00:00:00Z' })), writable });
      writes.push({ method, code: new Headers(init?.headers).get('X-House-Code'), url });
      if (writeStatus !== 200) return Response.json({ error: 'x' }, { status: writeStatus });
      const id = Number(url.pathname.split('/').at(-1));
      if (method === 'PUT') favs = [...favs, ...[...Object.values(searchResults).flat(), ...TOP, ...ANIM].filter((c) => c.id === id)];
      else favs = favs.filter((c) => c.id !== id);
      return Response.json({ ok: true });
    }
    if (url.pathname === '/api/search') {
      searchUrls.push(url);
      return Response.json({ results: searchResults[url.searchParams.get('q') ?? ''] ?? [] });
    }
    if (url.pathname.startsWith('/api/movie/')) return Response.json({ error: 'x' }, { status: 502 });
    if (url.searchParams.get('recent') === '1') {
      recentUrls.push(url);
      if (recentStatus !== 200) return Response.json({ error: 'x' }, { status: recentStatus });
      return Response.json({ results: recentList, nextPage: null });
    }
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

test('abre em "Quem vai assistir hoje?" e Família mostra as fileiras', async () => {
  render(<App />);
  expect(screen.getByText('Quem vai assistir hoje?')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Família' }));
  expect(await screen.findByRole('region', { name: 'Os mais bem avaliados' })).toBeInTheDocument();
  expect(await screen.findByRole('region', { name: 'Animação' })).toBeInTheDocument();
  expect(discoverUrls.some((u) => u.searchParams.get('genres') === '16' && u.searchParams.get('mode') === 'familia')).toBe(true);
});

test('sem cumprimento: título oculto "Catálogo de Filmes"; hero mantém "Sugestão para hoje"', async () => {
  await enter();
  const hero = await screen.findByRole('region', { name: 'Destaque' });
  expect(within(hero).getByText('Sugestão para hoje')).toBeInTheDocument();
  expect(screen.getByRole('heading', { level: 1, name: 'Catálogo de Filmes' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: /^(Bom dia|Boa tarde|Boa noite)$/ })).not.toBeInTheDocument();
});

test('letreiro só no Casal, com uma das frases', async () => {
  await enter('Família');
  expect(screen.queryByRole('figure', { name: 'Letreiro' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Trocar perfil/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Casal' }));
  const sign = await screen.findByRole('figure', { name: 'Letreiro' });
  expect(QUOTES.some((q) => sign.textContent?.includes(q.text) && sign.textContent?.includes(q.author))).toBe(true);
});

test('a frase não muda entre trocas de perfil', async () => {
  await enter('Casal');
  const first = (await screen.findByRole('figure', { name: 'Letreiro' })).textContent;
  fireEvent.click(screen.getByRole('button', { name: /Só os nossos/ }));
  expect(screen.getByRole('figure', { name: 'Letreiro' }).textContent).toBe(first);
});

test('a altura do cabeçalho vai para --topbar-h', async () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ height: 150 } as DOMRect);
  await enter('Casal');
  await waitFor(() => expect(document.documentElement.style.getPropertyValue('--topbar-h')).toBe('150px'));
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
  expect(screen.getByRole('button', { name: /Outra sugestão/ })).toBeDisabled();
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

test('desligar "Só os nossos" recarrega com soNossos=0 e mostra o selo Temos', async () => {
  await enter();
  const top = await screen.findByRole('region', { name: 'Os mais bem avaliados' });
  await within(top).findByRole('button', { name: /Divertida Mente 2/ });
  expect(within(row('Os mais bem avaliados')).queryByRole('img', { name: 'Temos' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Só os nossos/ }));
  await waitFor(() => expect(discoverUrls.at(-1)?.searchParams.get('soNossos')).toBe('0'));
  await waitFor(() => expect(within(row('Os mais bem avaliados')).getAllByRole('img', { name: 'Temos' })).toHaveLength(1));
});

test('pôster com nota 8,0 ou mais tem moldura premium; nota com vírgula', async () => {
  byGenre[''] = { results: [card({ id: 7, title: 'O Poderoso Chefão', voteAverage: 8.7 }), card({ id: 8, title: 'Duna', voteAverage: 7.9 })] };
  await enter();
  const top = await screen.findByRole('region', { name: 'Os mais bem avaliados' });
  const chefao = await within(top).findByRole('button', { name: /O Poderoso Chefão/ });
  expect(chefao).toHaveClass('premium');
  expect(within(chefao).getByText('★ 8,7')).toBeInTheDocument();
  expect(within(top).getByRole('button', { name: /Duna/ })).not.toHaveClass('premium');
});

test('🎲 troca o destaque e "Mais informações" abre os detalhes', async () => {
  await enter();
  await screen.findByRole('region', { name: 'Animação' });
  fireEvent.click(screen.getByRole('button', { name: /Outra sugestão/ }));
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
  expect(screen.getByRole('button', { name: /Outra sugestão/ })).toBeDisabled();
  expect(screen.queryByText('Filme Velho')).not.toBeInTheDocument();
});

// ---------- Favoritos ----------
const AMELIE = card({ id: 20, title: 'Amélie', year: 2001, isHouse: false, providers: { flatrate: [], rent: [], buy: [] } });
const nav = () => screen.getByRole('navigation', { name: 'Navegação' });
const goFav = async () => {
  fireEvent.click(within(nav()).getByRole('button', { name: 'Favoritos' }));
};

test('barra inferior só depois do perfil; Favoritos esconde filtros e mostra o título do perfil', async () => {
  render(<App />);
  expect(screen.queryByRole('navigation', { name: 'Navegação' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Casal' }));
  expect(within(nav()).getByRole('button', { name: 'Descobrir' })).toHaveAttribute('aria-current', 'page');
  await goFav();
  expect(within(nav()).getByRole('button', { name: 'Favoritos' })).toHaveAttribute('aria-current', 'page');
  expect(await screen.findByRole('heading', { name: 'Os que nos marcaram' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Só os nossos/ })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Filtros/ })).not.toBeInTheDocument();
});

test('Família mostra "Para rever"; voltar a Descobrir não recarrega o catálogo', async () => {
  await enter();
  await screen.findByRole('region', { name: 'Animação' });
  await waitFor(() => expect(discoverUrls.length).toBeGreaterThan(0));
  await new Promise((r) => setTimeout(r, 30));
  const n = discoverUrls.length;
  await goFav();
  expect(await screen.findByRole('heading', { name: 'Para rever' })).toBeInTheDocument();
  fireEvent.click(within(nav()).getByRole('button', { name: 'Descobrir' }));
  expect(screen.getByRole('button', { name: /Só os nossos/ })).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Animação' })).toBeInTheDocument();
  await new Promise((r) => setTimeout(r, 30));
  expect(discoverUrls.length).toBe(n);
});

test('lista com pôsteres, contagem plural/singular e onde assistir', async () => {
  favs = [card({ id: 1, title: 'Divertida Mente 2' }), card({ id: 2, title: 'Paddington 2', providers: { flatrate: [], rent: [], buy: [] } })];
  await enter('Casal');
  await goFav();
  const grid = await screen.findByRole('list', { name: 'Favoritos' });
  expect(await within(grid).findByRole('button', { name: /Divertida Mente 2/ })).toBeInTheDocument();
  expect(within(grid).getByRole('button', { name: /Paddington 2/ })).toBeInTheDocument();
  expect(screen.getByText('2 filmes · Casal')).toBeInTheDocument();
  expect(within(grid).getByText('Na Netflix')).toBeInTheDocument();
  expect(within(grid).getByText('Fora dos streamings')).toBeInTheDocument();
});

test('um filme: "1 filme · Casal"', async () => {
  favs = [card({})];
  await enter('Casal');
  await goFav();
  expect(await screen.findByText('1 filme · Casal')).toBeInTheDocument();
});

test('lista vazia mostra o texto da spec', async () => {
  await enter();
  await goFav();
  expect(await screen.findByText('Nenhum filme guardado ainda. Busque pelo nome ou toque em ♡ nos detalhes de um filme.')).toBeInTheDocument();
});

test('writable:false mostra aviso e desativa o coração dos detalhes', async () => {
  writable = false;
  favs = [card({})];
  await enter('Casal');
  await goFav();
  expect(await screen.findByText('Favoritos só para ver: o código da casa não está configurado no servidor.')).toBeInTheDocument();
  fireEvent.click(await screen.findByRole('button', { name: /Divertida Mente 2/ }));
  expect(await screen.findByRole('button', { name: /Nos favoritos/ })).toBeDisabled();
});

test('detalhes: botão de favorito por perfil; sem código abre o painel, salvar grava e aparece nos Favoritos', async () => {
  await enter('Casal');
  const top = await screen.findByRole('region', { name: 'Os mais bem avaliados' });
  fireEvent.click(await within(top).findByRole('button', { name: /Divertida Mente 2/ }));
  const sheet = await screen.findByRole('dialog', { name: /Divertida Mente 2/ });
  fireEvent.click(within(sheet).getByRole('button', { name: '♡ Guardar nos favoritos do Casal' }));
  const dlg = await screen.findByRole('dialog', { name: 'Código da casa' });
  fireEvent.change(within(dlg).getByLabelText('Código da casa'), { target: { value: 'segredo' } });
  fireEvent.click(within(dlg).getByRole('button', { name: 'Salvar' }));
  expect(await screen.findByRole('button', { name: '♥ Nos favoritos' })).toBeInTheDocument();
  await waitFor(() => expect(writes).toHaveLength(1));
  expect(writes[0]).toMatchObject({ method: 'PUT', code: 'segredo' });
  fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
  await goFav();
  expect(await screen.findByText('1 filme · Casal')).toBeInTheDocument();
});

test('detalhes na Família dizem "da Família"', async () => {
  await enter();
  const top = await screen.findByRole('region', { name: 'Os mais bem avaliados' });
  fireEvent.click(await within(top).findByRole('button', { name: /Divertida Mente 2/ }));
  expect(await screen.findByRole('button', { name: '♡ Guardar nos favoritos da Família' })).toBeInTheDocument();
});

test('busca: 400 ms depois, /api/search; resultados substituem a grade; guardar; limpar volta', async () => {
  localStorage.setItem('catalogo-filmes:house-code', 'segredo');
  searchResults = { ame: [AMELIE] };
  favs = [card({})];
  await enter('Casal');
  await goFav();
  await screen.findByRole('list', { name: 'Favoritos' });
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'ame' } });
  expect(searchUrls).toHaveLength(0);
  await waitFor(() => expect(searchUrls).toHaveLength(1), { timeout: 2000 });
  expect(searchUrls[0].searchParams.get('q')).toBe('ame');
  expect(await screen.findByText('Amélie')).toBeInTheDocument();
  expect(screen.queryByRole('list', { name: 'Favoritos' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Guardar Amélie' }));
  expect(await screen.findByRole('button', { name: 'Remover Amélie' })).toBeInTheDocument();
  await waitFor(() => expect(writes.some((w) => w.method === 'PUT')).toBe(true));
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } });
  expect(await screen.findByRole('list', { name: 'Favoritos' })).toBeInTheDocument();
  expect(screen.getByText('2 filmes · Casal')).toBeInTheDocument();
});

test('busca fora de ordem: resposta antiga é descartada', async () => {
  const pending: Record<string, (r: Response) => void> = {};
  const base = globalThis.fetch;
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    if (url.pathname === '/api/search') {
      return new Promise<Response>((res) => { pending[url.searchParams.get('q')!] = res; });
    }
    return base(input, init);
  }) as typeof fetch;
  await enter('Casal');
  await goFav();
  const box = await screen.findByRole('searchbox');
  fireEvent.change(box, { target: { value: 'am' } });
  await waitFor(() => expect(pending.am).toBeDefined(), { timeout: 2000 });
  fireEvent.change(box, { target: { value: 'amelie' } });
  await waitFor(() => expect(pending.amelie).toBeDefined(), { timeout: 2000 });
  pending.amelie(Response.json({ results: [AMELIE] }));
  expect(await screen.findByText('Amélie')).toBeInTheDocument();
  pending.am(Response.json({ results: [card({ id: 30, title: 'Amadeus' })] }));
  await new Promise((r) => setTimeout(r, 30));
  expect(screen.queryByText('Amadeus')).not.toBeInTheDocument();
  expect(screen.getByText('Amélie')).toBeInTheDocument();
});

test('configurações: código salvo pode ser esquecido', async () => {
  localStorage.setItem('catalogo-filmes:house-code', 'segredo');
  await enter();
  fireEvent.click(screen.getByRole('button', { name: 'Configurações' }));
  const dlg = await screen.findByRole('dialog', { name: 'Configurações' });
  expect(within(dlg).getByText('Código salvo neste aparelho')).toBeInTheDocument();
  fireEvent.click(within(dlg).getByRole('button', { name: 'Esquecer código' }));
  expect(within(dlg).getByText('Nenhum código salvo')).toBeInTheDocument();
  expect(localStorage.getItem('catalogo-filmes:house-code')).toBeNull();
});

test('trocar de perfil volta para Descobrir', async () => {
  await enter();
  await goFav();
  fireEvent.click(screen.getByRole('button', { name: /Trocar perfil/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Casal' }));
  expect(within(nav()).getByRole('button', { name: 'Descobrir' })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('button', { name: /Só os nossos/ })).toBeInTheDocument();
});

test('painel do código (StrictMode): foco no campo, Tab/Shift+Tab presos, Escape fecha e devolve o foco', async () => {
  render(<StrictMode><App /></StrictMode>);
  fireEvent.click(screen.getByRole('button', { name: 'Casal' }));
  const top = await screen.findByRole('region', { name: 'Os mais bem avaliados' });
  fireEvent.click(await within(top).findByRole('button', { name: /Divertida Mente 2/ }));
  const sheet = await screen.findByRole('dialog', { name: /Divertida Mente 2/ });
  const heartBtn = within(sheet).getByRole('button', { name: /Guardar nos favoritos/ });
  heartBtn.focus();
  fireEvent.click(heartBtn);
  const dlg = await screen.findByRole('dialog', { name: 'Código da casa' });
  const field = within(dlg).getByLabelText('Código da casa');
  expect(field).toHaveFocus();
  fireEvent.change(field, { target: { value: 'x' } });
  const close = within(dlg).getByRole('button', { name: 'Fechar' });
  const save = within(dlg).getByRole('button', { name: 'Salvar' });
  save.focus();
  fireEvent.keyDown(save, { key: 'Tab' });
  expect(close).toHaveFocus();
  fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
  expect(save).toHaveFocus();
  fireEvent.keyDown(save, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Código da casa' })).not.toBeInTheDocument());
  expect(writes).toHaveLength(0);
  expect(heartBtn).toHaveFocus();
});

test('trocar de tela antes de 400 ms cancela a busca pendente', async () => {
  await enter('Casal');
  await goFav();
  fireEvent.change(await screen.findByRole('searchbox'), { target: { value: 'ame' } });
  expect(await screen.findByText('Buscando…')).toBeInTheDocument();
  fireEvent.click(within(nav()).getByRole('button', { name: 'Descobrir' }));
  await new Promise((r) => setTimeout(r, 700));
  expect(searchUrls).toHaveLength(0);
});

test('falha ao gravar pelos detalhes: coração volta e o aviso aparece com a folha aberta', async () => {
  saveHouseCode('segredo');
  writeStatus = 500;
  await enter('Casal');
  const top = await screen.findByRole('region', { name: 'Os mais bem avaliados' });
  fireEvent.click(await within(top).findByRole('button', { name: /Divertida Mente 2/ }));
  const sheet = await screen.findByRole('dialog', { name: /Divertida Mente 2/ });
  fireEvent.click(within(sheet).getByRole('button', { name: '♡ Guardar nos favoritos do Casal' }));
  expect(await screen.findByText('Não deu para salvar. Tente de novo.')).toBeInTheDocument();
  expect(within(sheet).getByRole('button', { name: '♡ Guardar nos favoritos do Casal' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Dispensar' }));
  expect(screen.queryByText('Não deu para salvar. Tente de novo.')).not.toBeInTheDocument();
});

test('favorito stale nos detalhes não mostra a nota 0.0', async () => {
  favs = [card({ voteAverage: 0, id: 9, title: 'Antigo' })];
  const base = globalThis.fetch;
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const res = await base(input, init);
    if (new URL(String(input), 'http://localhost').pathname === '/api/favorites' && (init?.method ?? 'GET') === 'GET') {
      const body = await res.json();
      return Response.json({ ...body, results: body.results.map((r: object) => ({ ...r, stale: true })) });
    }
    return res;
  }) as typeof fetch;
  await enter('Casal');
  await goFav();
  fireEvent.click(await screen.findByRole('button', { name: 'Antigo' }));
  const sheet = await screen.findByRole('dialog', { name: 'Antigo' });
  expect(within(sheet).queryByText(/★/)).not.toBeInTheDocument();
});

test('escolher Comédia troca as fileiras por uma grade de comédias; Tudo volta', async () => {
  byGenre['35'] = { results: [card({ id: 20, title: 'Curtindo a Vida Adoidado' })], nextPage: 2 };
  await enter('Casal');
  const bar = await screen.findByRole('navigation', { name: 'Gêneros' });
  fireEvent.click(within(bar).getByRole('button', { name: 'Comédia' }));
  const grid = await screen.findByRole('region', { name: 'Comédia' });
  expect(await within(grid).findByRole('button', { name: /Curtindo a Vida Adoidado/ })).toBeInTheDocument();
  expect(within(bar).getByRole('button', { name: 'Comédia' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.queryByRole('region', { name: 'Os mais bem avaliados' })).not.toBeInTheDocument(); // hidden
  expect(discoverUrls.at(-1)?.searchParams.get('genres')).toBe('35');
  fireEvent.click(within(grid).getByRole('button', { name: 'Ver mais' }));
  await waitFor(() => expect(discoverUrls.at(-1)?.searchParams.get('page')).toBe('2'));
  fireEvent.click(within(bar).getByRole('button', { name: 'Tudo' }));
  expect(await screen.findByRole('region', { name: 'Os mais bem avaliados' })).toBeInTheDocument();
});

test('Família não oferece Terror e oferece Família', async () => {
  await enter('Família');
  const bar = await screen.findByRole('navigation', { name: 'Gêneros' });
  expect(within(bar).queryByRole('button', { name: 'Terror' })).not.toBeInTheDocument();
  expect(within(bar).getByRole('button', { name: 'Família' })).toBeInTheDocument();
});

test('gênero sem filmes mostra mensagem com direção', async () => {
  await enter('Casal');
  fireEvent.click(within(await screen.findByRole('navigation', { name: 'Gêneros' })).getByRole('button', { name: 'Terror' }));
  expect(await screen.findByText(/Nenhum filme de Terror com esses filtros\. Desligue “Só os nossos”/)).toBeInTheDocument();
});

test('trocar "Só os nossos" com gênero aberto volta para Tudo', async () => {
  byGenre['35'] = { results: [card({ id: 20, title: 'Curtindo a Vida Adoidado' })] };
  await enter('Casal');
  fireEvent.click(within(await screen.findByRole('navigation', { name: 'Gêneros' })).getByRole('button', { name: 'Comédia' }));
  await screen.findByRole('region', { name: 'Comédia' });
  fireEvent.click(screen.getByRole('button', { name: /Só os nossos/ }));
  expect(await screen.findByRole('region', { name: 'Os mais bem avaliados' })).toBeInTheDocument();
  // A fileira "Comédia" também é uma região; o que deve sumir é a grade do gênero.
  expect(document.querySelector('.genre-grid')).toBeNull();
  expect(screen.getByRole('navigation', { name: 'Gêneros' })).toBeInTheDocument();
});

test('ir aos Favoritos e voltar mantém o gênero; barra só em Descobrir', async () => {
  byGenre['35'] = { results: [card({ id: 20, title: 'Curtindo a Vida Adoidado' })] };
  await enter('Casal');
  fireEvent.click(within(await screen.findByRole('navigation', { name: 'Gêneros' })).getByRole('button', { name: 'Comédia' }));
  await screen.findByRole('region', { name: 'Comédia' });
  await goFav();
  expect(screen.queryByRole('navigation', { name: 'Gêneros' })).not.toBeInTheDocument();
  fireEvent.click(within(nav()).getByRole('button', { name: /Descobrir/ }));
  expect(await screen.findByRole('region', { name: 'Comédia' })).toBeInTheDocument();
});

test('favorito com nota 8+ mostra a moldura premium; abaixo disso não', async () => {
  favs = [card({ id: 1, title: 'Cidade de Deus', voteAverage: 8.6 }), card({ id: 2, title: 'Paddington 2', voteAverage: 7.4 })];
  await enter('Casal');
  await goFav();
  const grid = await screen.findByRole('list', { name: 'Favoritos' });
  expect(await within(grid).findByRole('button', { name: /Cidade de Deus/ })).toHaveClass('fav-poster', 'premium');
  expect(within(grid).getByRole('button', { name: /Paddington 2/ })).not.toHaveClass('premium');
});

test('trocar de gênero com a página rolada leva o conteúdo para baixo da barra; no topo não rola', async () => {
  byGenre['16'] = { results: ANIM };
  const spy = vi.fn();
  Element.prototype.scrollIntoView = spy;
  const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');
  await enter();
  await screen.findByRole('region', { name: 'Animação' });
  const bar = screen.getByRole('navigation', { name: 'Gêneros' });
  rect.mockReturnValue({ top: 600 } as DOMRect); // acima da barra: não rola
  fireEvent.click(within(bar).getByRole('button', { name: 'Animação' }));
  expect(within(bar).getByRole('button', { name: 'Animação' })).toHaveAttribute('aria-pressed', 'true');
  expect(spy).not.toHaveBeenCalled();
  rect.mockReturnValue({ top: -400 } as DOMRect); // rolado: rola
  fireEvent.click(within(bar).getByRole('button', { name: 'Tudo' }));
  await waitFor(() => expect(spy).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' }));
});

test('Família pede ageLimit=10 mesmo com 12 salvo', async () => {
  localStorage.setItem('catalogo-filmes:settings', JSON.stringify({ familyAgeLimit: '12' }));
  await enter('Família');
  await screen.findByRole('region', { name: 'Animação' });
  expect(discoverUrls.length).toBeGreaterThan(0);
  expect(discoverUrls.every((u) => u.searchParams.get('ageLimit') === '10')).toBe(true);
});

test('Configurações não oferecem mais a idade da Família', async () => {
  await enter();
  fireEvent.click(screen.getByRole('button', { name: 'Configurações' }));
  expect(screen.queryByLabelText(/Idade máxima/)).not.toBeInTheDocument();
});

test('nota 7,95 aparece 7,9 sem moldura', async () => {
  byGenre[''] = { results: [card({ id: 31, title: 'Quase', voteAverage: 7.95 })] };
  await enter();
  const b = await within(await screen.findByRole('region', { name: 'Os mais bem avaliados' })).findByRole('button', { name: /Quase/ });
  expect(b).not.toHaveClass('premium');
  expect(within(b).getByText('★ 7,9')).toBeInTheDocument();
});

test('Família: app marcado e gêneros com desenho; Casal sem', async () => {
  const { container } = render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Família' }));
  const bar = await screen.findByRole('navigation', { name: 'Gêneros' });
  expect(container.querySelector('.app')).toHaveAttribute('data-perfil', 'familia');
  const aventura = within(bar).getByRole('button', { name: 'Aventura' });
  expect(aventura.querySelector('svg')).not.toBeNull();
  expect(within(bar).getByRole('button', { name: 'Tudo' }).querySelector('svg')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Trocar perfil/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Casal' }));
  const bar2 = await screen.findByRole('navigation', { name: 'Gêneros' });
  expect(container.querySelector('.app')).toHaveAttribute('data-perfil', 'casal');
  expect(within(bar2).getByRole('button', { name: 'Aventura' }).querySelector('svg')).toBeNull();
});

const heroImg = (hero: HTMLElement) => waitFor(() => {
  const i = hero.querySelector('img.tela-img');
  expect(i).not.toBeNull();
  return i!;
});
/** Troca o destaque do Casal para o OUTRO filme do TOP (2 filmes) e espera o título mudar. */
const nextHero = async (hero: HTMLElement) => {
  const before = within(hero).getByRole('heading').textContent;
  // Math.random também sorteia a frase e o destaque inicial: escolha o próximo valor para cair no OUTRO filme
  vi.spyOn(Math, 'random').mockReturnValue(before === 'Divertida Mente 2' ? 0.99 : 0);
  fireEvent.click(within(hero).getByRole('button', { name: /Outra sugestão/ }));
  await waitFor(() => expect(within(hero).getByRole('heading').textContent).not.toBe(before));
  return before;
};

test('Casal: destaque aquece até a imagem carregar', async () => {
  await enter('Casal');
  const hero = await screen.findByRole('region', { name: 'Destaque' });
  const status = within(hero).getByRole('status');
  expect(status).toHaveTextContent('Preparando a sessão…');
  expect(hero.querySelector('.tela')).toHaveAttribute('data-state', 'aquecendo');
  expect(hero.querySelector('[aria-busy]')).toBeNull();
  fireEvent.load(await heroImg(hero));
  await waitFor(() => expect(status).toBeEmptyDOMElement());
  // A mesma região de status continua montada (leitores de tela anunciam mudanças nela).
  expect(within(hero).getByRole('status')).toBe(status);
  expect(hero.querySelector('.tela')).toHaveAttribute('data-state', 'pronto');
  expect(within(hero).getByRole('heading', { name: /Divertida Mente 2|Paddington 2/ })).toBeInTheDocument();
});
test('Casal: filme sem imagem nenhuma não fica aquecendo', async () => {
  byGenre[''] = { results: [card({ id: 41, title: 'Sem Imagem', posterPath: null, backdropPath: null })] };
  await enter('Casal');
  const hero = await screen.findByRole('region', { name: 'Destaque' });
  await within(hero).findByRole('heading', { name: 'Sem Imagem' });
  expect(within(hero).getByRole('status')).toBeEmptyDOMElement();
});
test('Casal: Outra sugestão volta a aquecer', async () => {
  await enter('Casal');
  const hero = await screen.findByRole('region', { name: 'Destaque' });
  fireEvent.load(await heroImg(hero));
  await waitFor(() => expect(within(hero).getByRole('status')).toBeEmptyDOMElement());
  await nextHero(hero);
  expect(within(hero).getByRole('status')).toHaveTextContent('Preparando a sessão…');
});
test('Casal: voltar a um filme cuja imagem falhou não trava o aquecimento', async () => {
  await enter('Casal');
  const hero = await screen.findByRole('region', { name: 'Destaque' });
  fireEvent.error(await heroImg(hero)); // A falha
  await waitFor(() => expect(within(hero).getByRole('status')).toBeEmptyDOMElement());
  const a = await nextHero(hero); // vai para B
  fireEvent.load(await heroImg(hero)); // B carrega
  await waitFor(() => expect(within(hero).getByRole('status')).toBeEmptyDOMElement());
  await nextHero(hero); // volta para A
  expect(within(hero).getByRole('heading').textContent).toBe(a);
  expect(within(hero).getByRole('status')).toBeEmptyDOMElement();
  expect(hero.querySelector('.tela')).toHaveAttribute('data-state', 'pronto');
});
test('Casal: tudo vazio não deixa o telão aquecendo', async () => {
  byGenre = {};
  await enter('Casal');
  await screen.findByText(/Nenhum filme com esses filtros/);
  const hero = screen.getByRole('region', { name: 'Destaque' });
  expect(within(hero).getByRole('status')).toBeEmptyDOMElement();
  expect(hero.querySelector('.tela')).toHaveAttribute('data-state', 'pronto');
  expect(within(hero).queryByRole('heading')).toBeNull();
});
test('Casal: imagem que não chega não esconde os dados para sempre (8 s)', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    await enter('Casal');
    const hero = await screen.findByRole('region', { name: 'Destaque' });
    const img = await heroImg(hero); // nunca dispara load/error
    expect(within(hero).getByRole('status')).toHaveTextContent('Preparando a sessão…');
    act(() => { vi.advanceTimersByTime(7000); });
    expect(within(hero).getByRole('status')).toHaveTextContent('Preparando a sessão…');
    act(() => { vi.advanceTimersByTime(1000); });
    expect(within(hero).getByRole('status')).toBeEmptyDOMElement();
    expect(hero.querySelector('.tela')).toHaveAttribute('data-state', 'pronto');
    expect(img).not.toHaveClass('carregada');
    fireEvent.load(img); // chegou depois: acende normalmente
    expect(img).toHaveClass('carregada');
  } finally {
    vi.useRealTimers();
  }
});
test('Casal: detalhes param de aquecer quando a busca falha', async () => {
  let fail!: () => void;
  const real = globalThis.fetch;
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    if (url.pathname.startsWith('/api/movie/')) {
      return new Promise<Response>((resolve) => { fail = () => resolve(Response.json({ error: 'x' }, { status: 502 })); });
    }
    return real(input, init);
  }) as typeof fetch;
  await enter('Casal');
  const top = await screen.findByRole('region', { name: 'Os mais bem avaliados' });
  fireEvent.click(await within(top).findByRole('button', { name: /Divertida Mente 2/ }));
  const sheet = await screen.findByRole('dialog');
  // A imagem já chegou; quem segura o aquecimento é só a busca dos detalhes.
  fireEvent.load(sheet.querySelector('img.tela-img')!);
  expect(within(sheet).getByRole('status')).toHaveTextContent('Preparando a sessão…');
  await waitFor(() => expect(fail).toBeTypeOf('function'));
  fail();
  await within(sheet).findByText('Não deu para carregar os detalhes.');
  expect(within(sheet).getByRole('status')).toBeEmptyDOMElement();
});
test('Família continua com o destaque antigo, sem telão', async () => {
  await enter('Família');
  const hero = await screen.findByRole('region', { name: 'Destaque' });
  expect(hero.querySelector('.tela')).toBeNull();
});
test('película só na fileira dos mais bem avaliados', async () => {
  await enter('Casal');
  expect(await screen.findByRole('region', { name: 'Os mais bem avaliados' })).toHaveClass('pelicula');
});

test('destaque usa os do ano e as setas navegam em círculo', async () => {
  recentList = [card({ id: 51, title: 'Ano Um' }), card({ id: 52, title: 'Ano Dois' })];
  vi.spyOn(Math, 'random').mockReturnValue(0); // começa no primeiro
  await enter('Casal');
  const hero = await screen.findByRole('region', { name: 'Destaque' });
  await within(hero).findByRole('heading', { name: 'Ano Um' });
  fireEvent.click(within(hero).getByRole('button', { name: 'Próximo destaque' }));
  await within(hero).findByRole('heading', { name: 'Ano Dois' });
  fireEvent.click(within(hero).getByRole('button', { name: 'Próximo destaque' }));
  await within(hero).findByRole('heading', { name: 'Ano Um' });
  fireEvent.click(within(hero).getByRole('button', { name: 'Destaque anterior' }));
  await within(hero).findByRole('heading', { name: 'Ano Dois' });
});
test('lista do ano vazia: destaque usa os mais bem avaliados', async () => {
  recentList = [];
  await enter('Família');
  const hero = await screen.findByRole('region', { name: 'Destaque' });
  await within(hero).findByRole('heading', { name: /Divertida Mente 2|Paddington 2/ });
  // 2 filmes no "top": as setas provam que a lista do destaque é a fileira, não allMovies[0].
  expect(within(hero).getByRole('button', { name: 'Próximo destaque' })).toBeInTheDocument();
});
test('lista do ano com erro: destaque usa os mais bem avaliados', async () => {
  recentStatus = 502;
  await enter('Família');
  const hero = await screen.findByRole('region', { name: 'Destaque' });
  await within(hero).findByRole('heading', { name: /Divertida Mente 2|Paddington 2/ });
  expect(within(hero).getByRole('button', { name: 'Próximo destaque' })).toBeInTheDocument();
});
test('lista do ano que não responde: após 4 s o destaque cai nos mais bem avaliados', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    const base = globalThis.fetch;
    globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), 'http://localhost');
      if (url.searchParams.get('recent') !== '1') return base(input, init);
      return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      });
    }) as typeof fetch;
    await enter('Família');
    const hero = await screen.findByRole('region', { name: 'Destaque' });
    expect(within(hero).queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(4100); });
    await within(hero).findByRole('heading', { name: /Divertida Mente 2|Paddington 2/ });
    expect(within(hero).getByRole('button', { name: 'Próximo destaque' })).toBeInTheDocument();
  } finally {
    vi.useRealTimers();
  }
});
test('"Outra sugestão" fica desabilitado até a lista do destaque chegar', async () => {
  let release!: (r: Response) => void;
  const base = globalThis.fetch;
  globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    if (url.searchParams.get('recent') !== '1') return base(input, init);
    return new Promise<Response>((res) => { release = res; });
  }) as typeof fetch;
  await enter('Família');
  await screen.findByRole('region', { name: 'Animação' });
  expect(screen.getByRole('button', { name: /Outra sugestão/ })).toBeDisabled();
  await act(async () => { release(Response.json({ results: [card({ id: 51, title: 'Ano Um' }), card({ id: 52, title: 'Ano Dois' })], nextPage: null })); });
  await waitFor(() => expect(screen.getByRole('button', { name: /Outra sugestão/ })).toBeEnabled());
});
test('filtros do destaque mais rígidos que as fileiras: com filme no destaque não aparece "Nenhum filme"', async () => {
  recentList = [card({ id: 51, title: 'Ano Um' }), card({ id: 52, title: 'Ano Dois' })];
  byGenre = {};
  await enter('Família');
  await screen.findByRole('heading', { name: /Ano Um|Ano Dois/ });
  await new Promise((r) => setTimeout(r, 30));
  expect(screen.queryByText(/Nenhum filme com esses filtros/)).not.toBeInTheDocument();
});
test('anuncia "Destaque i de n" para leitores de tela ao navegar', async () => {
  recentList = [card({ id: 51, title: 'Ano Um' }), card({ id: 52, title: 'Ano Dois' })];
  vi.spyOn(Math, 'random').mockReturnValue(0);
  await enter('Casal');
  const hero = await screen.findByRole('region', { name: 'Destaque' });
  await within(hero).findByRole('heading', { name: 'Ano Um' }).catch(() => undefined);
  const live = hero.querySelector('[aria-live="polite"]')!;
  await waitFor(() => expect(live).toHaveTextContent('Destaque 1 de 2: Ano Um'));
  fireEvent.click(within(hero).getByRole('button', { name: 'Próximo destaque' }));
  await waitFor(() => expect(live).toHaveTextContent('Destaque 2 de 2: Ano Dois'));
});
test('com 1 filme não há setas', async () => {
  recentList = [card({ id: 51, title: 'Ano Um' })];
  byGenre[''] = { results: [card({ id: 51, title: 'Ano Um' })] };
  await enter('Família');
  const hero = await screen.findByRole('region', { name: 'Destaque' });
  await within(hero).findByRole('heading', { name: 'Ano Um' });
  expect(within(hero).queryByRole('button', { name: 'Próximo destaque' })).not.toBeInTheDocument();
});
test('trocar filtros recarrega a lista do destaque', async () => {
  recentList = [card({ id: 51, title: 'Ano Um' }), card({ id: 52, title: 'Ano Dois' })];
  await enter('Casal');
  await screen.findByRole('heading', { name: /Ano Um|Ano Dois/ });
  const before = recentUrls.length;
  fireEvent.click(screen.getByRole('button', { name: /Só os nossos/ }));
  await waitFor(() => expect(recentUrls.length).toBe(before + 1));
  expect(recentUrls.at(-1)?.searchParams.get('soNossos')).toBe('0');
});

test('Casal: clicar no telão abre os detalhes, como "Mais informações"', async () => {
  await enter('Casal');
  const hero = await screen.findByRole('region', { name: 'Destaque' });
  const title = (await within(hero).findByRole('heading')).textContent!;
  fireEvent.click(hero.querySelector('.tela')!);
  expect(await screen.findByRole('dialog', { name: new RegExp(title) })).toBeInTheDocument();
});

test('Casal: telão sem filme não abre nada', async () => {
  byGenre = {};
  await enter('Casal');
  const hero = await screen.findByRole('region', { name: 'Destaque' });
  await screen.findByText(/Nenhum filme com esses filtros/);
  fireEvent.click(hero.querySelector('.tela')!);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

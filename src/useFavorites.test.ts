// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { FavoriteCard, Filters, MovieCard } from '../shared/types';
import { loadHouseCode, saveHouseCode } from './houseCode';
import { useFavorites } from './useFavorites';

const filters = (over: Partial<Filters> = {}): Filters => ({
  mode: 'familia', soNossos: false, houseProviderIds: [8], providerIds: [], accessTypes: [],
  genreIds: [], minRating: 0, minVotes: 0, familyAgeLimit: '12', ...over,
});
const fav = (id: number, title = `Filme ${id}`): FavoriteCard => ({
  id, title, year: 2020, posterPath: null, backdropPath: null, voteAverage: 7, runtime: 90,
  rating: { value: 'L', source: 'BR' }, providers: { flatrate: [], rent: [], buy: [] }, isHouse: false,
  addedAt: '2024-01-01T00:00:00.000Z',
});
const movie = (id: number): MovieCard => { const { addedAt: _a, ...m } = fav(id); return m; };

let lists: Record<string, () => Promise<Response> | Response>;
let writes: { method: string; url: URL; code: string | null }[];
let writeStatus: number;
let getUrls: URL[];

beforeEach(() => {
  localStorage.clear();
  writes = []; getUrls = []; writeStatus = 200;
  lists = { familia: () => Response.json({ results: [fav(1)], writable: true }), casal: () => Response.json({ results: [fav(9)], writable: true }) };
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    if (init?.method === 'PUT' || init?.method === 'DELETE') {
      const code = new Headers(init.headers).get('X-House-Code');
      writes.push({ method: init.method, url, code });
      if (writeStatus === 200) return Response.json({ ok: true });
      return Response.json({ error: 'Limite de 200 favoritos' }, { status: writeStatus });
    }
    getUrls.push(url);
    return lists[url.searchParams.get('mode') ?? 'familia']();
  }) as typeof fetch;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const setup = async (f = filters()) => {
  const hook = renderHook(({ f }) => useFavorites(f), { initialProps: { f } });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return hook;
};

test('carrega ao montar e recarrega ao mudar perfil ou limite de idade', async () => {
  const { result, rerender } = await setup();
  expect(result.current.items.map((i) => i.id)).toEqual([1]);
  rerender({ f: filters({ familyAgeLimit: '16' }) });
  await waitFor(() => expect(getUrls.some((u) => u.searchParams.get('ageLimit') === '16')).toBe(true));
  rerender({ f: filters({ mode: 'casal' }) });
  await waitFor(() => expect(result.current.items.map((i) => i.id)).toEqual([9]));
});

test('não recarrega por outros filtros', async () => {
  const { rerender } = await setup();
  const n = getUrls.length;
  rerender({ f: filters({ minRating: 7 }) });
  expect(getUrls.length).toBe(n);
});

test('falha ao carregar define error', async () => {
  lists.familia = () => Response.json({ error: 'x' }, { status: 502 });
  const { result } = await setup();
  expect(result.current.error).toBe('Não deu para carregar os favoritos.');
});

test('resposta atrasada de outro perfil é ignorada', async () => {
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  lists.casal = async () => { await gate; return Response.json({ results: [fav(9)], writable: true }); };
  const hook = renderHook(({ f }) => useFavorites(f), { initialProps: { f: filters({ mode: 'casal' }) } });
  hook.rerender({ f: filters() });
  await waitFor(() => expect(hook.result.current.items.map((i) => i.id)).toEqual([1]));
  await act(async () => { release(); await gate; });
  expect(hook.result.current.items.map((i) => i.id)).toEqual([1]);
});

test('toggle sem código pede o código; submitCode salva e grava', async () => {
  const { result } = await setup();
  act(() => result.current.toggle(movie(5)));
  expect(result.current.needsCode).toBe(true);
  expect(writes).toHaveLength(0);
  act(() => result.current.submitCode('lareira42'));
  expect(loadHouseCode()).toBe('lareira42');
  await waitFor(() => expect(writes).toHaveLength(1));
  expect(writes[0].method).toBe('PUT');
  expect(writes[0].code).toBe('lareira42');
  expect(result.current.needsCode).toBe(false);
  expect(result.current.items[0].id).toBe(5);
});

test('cancelCode fecha o painel sem gravar', async () => {
  const { result } = await setup();
  act(() => result.current.toggle(movie(5)));
  act(() => result.current.cancelCode());
  expect(result.current.needsCode).toBe(false);
  expect(writes).toHaveLength(0);
});

test('adicionar é otimista e desfaz com notice se falhar (500)', async () => {
  saveHouseCode('lareira42');
  const { result } = await setup();
  writeStatus = 500;
  act(() => result.current.toggle(movie(5)));
  expect(result.current.items[0].id).toBe(5);
  expect(result.current.isFavorite(5)).toBe(true);
  await waitFor(() => expect(result.current.notice).toBe('Não deu para salvar. Tente de novo.'));
  expect(result.current.items.map((i) => i.id)).toEqual([1]);
  act(() => result.current.dismissNotice());
  expect(result.current.notice).toBeNull();
});

test('remover favorito sai na hora e faz DELETE', async () => {
  saveHouseCode('lareira42');
  const { result } = await setup();
  act(() => result.current.toggle(movie(1)));
  expect(result.current.items).toHaveLength(0);
  await waitFor(() => expect(writes[0]?.method).toBe('DELETE'));
});

test('401 apaga o código, desfaz e pede de novo; reenviar grava', async () => {
  saveHouseCode('errado');
  const { result } = await setup();
  writeStatus = 401;
  act(() => result.current.toggle(movie(5)));
  await waitFor(() => expect(result.current.wrongCode).toBe(true));
  expect(result.current.needsCode).toBe(true);
  expect(loadHouseCode()).toBeNull();
  expect(result.current.items.map((i) => i.id)).toEqual([1]);
  writeStatus = 200;
  act(() => result.current.submitCode('certo'));
  await waitFor(() => expect(writes.at(-1)?.code).toBe('certo'));
  expect(result.current.wrongCode).toBe(false);
  expect(result.current.items[0].id).toBe(5);
});

test('422 e 409 mostram mensagens próprias', async () => {
  saveHouseCode('x');
  const { result } = await setup();
  writeStatus = 422;
  act(() => result.current.toggle(movie(5)));
  await waitFor(() => expect(result.current.notice).toBe('Esse filme passa do limite de idade da Família.'));
  writeStatus = 409;
  act(() => result.current.toggle(movie(6)));
  await waitFor(() => expect(result.current.notice).toBe('Limite de 200 favoritos'));
});

test('writable false vindo do GET desativa o toggle', async () => {
  saveHouseCode('x');
  lists.familia = () => Response.json({ results: [fav(1)], writable: false });
  const { result } = await setup();
  expect(result.current.writable).toBe(false);
  act(() => result.current.toggle(movie(5)));
  expect(writes).toHaveLength(0);
  expect(result.current.items.map((i) => i.id)).toEqual([1]);
});

test('gravações sobrepostas: falha de A não derruba B', async () => {
  saveHouseCode('x');
  const { result } = await setup();
  const orig = globalThis.fetch;
  let failA!: () => void;
  const gateA = new Promise<void>((r) => { failA = r; });
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === 'PUT' && String(input).includes('/5?')) {
      await gateA;
      return Response.json({ error: 'x' }, { status: 500 });
    }
    return orig(input, init);
  }) as typeof fetch;
  act(() => result.current.toggle(movie(5)));
  act(() => result.current.toggle(movie(6)));
  await waitFor(() => expect(result.current.items.map((i) => i.id)).toEqual([6, 5, 1]));
  await act(async () => { failA(); await gateA; });
  await waitFor(() => expect(result.current.items.map((i) => i.id)).toEqual([6, 1]));
});

test('reload durante gravação mantém a mudança otimista; toggle em voo é ignorado', async () => {
  saveHouseCode('x');
  const { result } = await setup();
  const orig = globalThis.fetch;
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === 'PUT') { await gate; return Response.json({ ok: true }); }
    return orig(input, init);
  }) as typeof fetch;
  act(() => result.current.toggle(movie(5)));
  act(() => result.current.toggle(movie(5)));
  act(() => result.current.reload());
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.items.map((i) => i.id)).toEqual([5, 1]);
  await act(async () => { release(); await gate; });
  expect(result.current.items.map((i) => i.id)).toEqual([5, 1]);
});

test('503 desfaz e desliga writable; toggle então não faz nada', async () => {
  saveHouseCode('x');
  const { result } = await setup();
  writeStatus = 503;
  act(() => result.current.toggle(movie(5)));
  await waitFor(() => expect(result.current.writable).toBe(false));
  expect(result.current.notice).toBe('Favoritos só para ver: o código da casa não está configurado no servidor.');
  expect(result.current.items.map((i) => i.id)).toEqual([1]);
  const n = writes.length;
  act(() => result.current.toggle(movie(6)));
  expect(writes.length).toBe(n);
  expect(result.current.items.map((i) => i.id)).toEqual([1]);
});

test('401 de sessão não pede o código da casa nem o esquece', async () => {
  saveHouseCode('codigo-certo');
  const { result } = await setup();
  globalThis.fetch = vi.fn(async () => Response.json({ error: 'x', code: 'session' }, { status: 401 })) as typeof fetch;
  await act(async () => { result.current.toggle(movie(5)); });
  expect(result.current.items.map((i) => i.id)).toEqual([1]);
  expect(result.current.needsCode).toBe(false);
  expect(result.current.notice).toBeNull();
  expect(loadHouseCode()).toBe('codigo-certo');
});

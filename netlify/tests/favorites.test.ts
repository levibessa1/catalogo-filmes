import { afterEach, beforeEach, vi } from 'vitest';
import favorites from '../functions/favorites.mts';
import { memoryStore, setFavoritesStoreForTests, type FavoriteRecord, type FavoritesStore } from '../lib/favorites-store';
import { clearCache } from '../lib/tmdb';
import { signIn } from './session-cookie';

const CODE = 'lareira42';
let store: FavoritesStore;

const cert = (c?: string) => ({ results: c ? [{ iso_3166_1: 'BR', release_dates: [{ certification: c }] }] : [] });
const MOVIES: Record<string, object> = {
  '10': { id: 10, title: 'Paddington 2', release_date: '2017-11-10', poster_path: '/p.jpg', backdrop_path: '/b.jpg', vote_average: 7.5, release_dates: cert('L') },
  '20': { id: 20, title: 'Filme Adulto', release_date: '2020-01-01', poster_path: null, vote_average: 6, release_dates: cert('16') },
  '30': { id: 30, title: 'Sem Classificação', release_date: '2021-01-01', poster_path: null, vote_average: 5, release_dates: cert() },
};

function mockFetch() {
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
    const m = new URL(String(input)).pathname.match(/\/movie\/(\d+)$/);
    const body = m && MOVIES[m[1]];
    return body ? Response.json(body) : new Response('{}', { status: 404 });
  }) as typeof fetch;
}

const call = async (method: string, mode: string, id: string, opts: { code?: string | null; query?: string } = {}) => {
  const code = opts.code === undefined ? CODE : opts.code;
  const req = new Request(`http://localhost/api/favorites/${mode}/${id}${opts.query ?? ''}`, {
    method,
    headers: { ...(await signIn()), ...(code === null ? {} : { 'X-House-Code': code }) },
  });
  return favorites(req, { params: { mode, id } } as never);
};
const put = (mode: string, id: string, opts?: { code?: string | null; query?: string }) => call('PUT', mode, id, opts);
const del = (mode: string, id: string, opts?: { code?: string | null; query?: string }) => call('DELETE', mode, id, opts);

beforeEach(() => {
  process.env.TMDB_TOKEN = 't';
  process.env.HOUSE_CODE = CODE;
  clearCache();
  store = memoryStore();
  setFavoritesStoreForTests(store);
  mockFetch();
});
afterEach(() => { vi.restoreAllMocks(); setFavoritesStoreForTests(null); });

describe('PUT /api/favorites/:mode/:id', () => {
  test('sem cabeçalho → 401 e store vazio', async () => {
    expect((await put('casal', '10', { code: null })).status).toBe(401);
    expect(await store.list('casal')).toEqual([]);
  });

  test('código errado → 401 e store vazio', async () => {
    expect((await put('casal', '10', { code: 'errado' })).status).toBe(401);
    expect(await store.list('casal')).toEqual([]);
  });

  test('sem HOUSE_CODE no servidor → 503', async () => {
    delete process.env.HOUSE_CODE;
    const res = await put('casal', '10');
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe('Favoritos desativados: configure HOUSE_CODE');
  });

  test('casal/10 com código → 200 e grava o registro', async () => {
    const res = await put('casal', '10');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    const rec = await store.get('casal', 10);
    expect(rec).toMatchObject({ id: 10, title: 'Paddington 2', year: 2017, posterPath: '/p.jpg', backdropPath: '/b.jpg', rating: { value: 'L', source: 'BR' } });
    expect(Number.isNaN(Date.parse(rec!.addedAt))).toBe(false);
  });

  test('put repetido mantém addedAt', async () => {
    await put('casal', '10');
    const first = (await store.get('casal', 10))!.addedAt;
    await new Promise((r) => setTimeout(r, 5));
    expect((await put('casal', '10')).status).toBe(200);
    expect((await store.get('casal', 10))!.addedAt).toBe(first);
  });

  test('Família: acima do limite e sem classificação → 422; Casal aceita', async () => {
    expect((await put('familia', '20', { query: '?ageLimit=12' })).status).toBe(422);
    expect((await put('familia', '30')).status).toBe(422);
    expect(await store.list('familia')).toEqual([]);
    expect((await put('casal', '20')).status).toBe(200);
  });

  test('mode inválido e id inválido → 400', async () => {
    expect((await put('amigos', '10')).status).toBe(400);
    expect((await put('casal', 'abc')).status).toBe(400);
  });

  test('TMDB 404 → 404 sem gravar', async () => {
    expect((await put('casal', '999')).status).toBe(404);
    expect(await store.list('casal')).toEqual([]);
  });

  test('limite de 200 por perfil; ID já existente passa', async () => {
    for (let i = 1000; i < 1200; i++) {
      const rec: FavoriteRecord = { id: i, title: `F${i}`, year: null, posterPath: null, backdropPath: null, rating: null, addedAt: new Date().toISOString() };
      await store.put('casal', rec);
    }
    const res = await put('casal', '10');
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('Limite de 200 favoritos');
    await store.put('casal', { id: 10, title: 'x', year: null, posterPath: null, backdropPath: null, rating: null, addedAt: new Date().toISOString() });
    // lista cheia (201 itens após o put acima) mas o ID já está nela
    expect((await put('casal', '10')).status).toBe(200);
  });

  test('PUTs simultâneos ficam ambos no store', async () => {
    const [a, b] = await Promise.all([put('casal', '10'), put('casal', '20')]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect((await store.list('casal')).map((r) => r.id).sort()).toEqual([10, 20]);
  });
});

describe('DELETE /api/favorites/:mode/:id', () => {
  test('remove do store', async () => {
    await put('casal', '10');
    const res = await del('casal', '10');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(await store.get('casal', 10)).toBeNull();
  });

  test('ID ausente → 200', async () => {
    expect((await del('casal', '10')).status).toBe(200);
  });

  test('sem código → 401 e não remove', async () => {
    await put('casal', '10');
    expect((await del('casal', '10', { code: null })).status).toBe(401);
    expect(await store.get('casal', 10)).not.toBeNull();
  });
});

describe('outros métodos', () => {
  test('GET e POST → 405', async () => {
    expect((await call('GET', 'casal', '10')).status).toBe(405);
    expect((await call('POST', 'casal', '10')).status).toBe(405);
  });
});

describe('falhas do store (Blobs)', () => {
  const broken = (over: Partial<FavoritesStore>): FavoritesStore => ({ ...memoryStore(), ...over });
  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => undefined); });

  test('GET: list rejeitando → 502 "Falha ao acessar os favoritos"', async () => {
    setFavoritesStoreForTests(broken({ list: async () => { throw new Error('blobs fora'); } }));
    const res = await favorites(
      new Request('http://localhost/api/favorites?mode=casal', { headers: await signIn() }),
      { params: {} } as never,
    );
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'Falha ao acessar os favoritos' });
  });

  test('PUT: store.get rejeitando → 502 de favoritos, não do TMDB', async () => {
    setFavoritesStoreForTests(broken({ get: async () => { throw new Error('blobs fora'); } }));
    const res = await put('casal', '10');
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'Falha ao acessar os favoritos' });
  });

  test('DELETE: remove rejeitando → 502 de favoritos', async () => {
    setFavoritesStoreForTests(broken({ remove: async () => { throw new Error('blobs fora'); } }));
    const res = await del('casal', '10');
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'Falha ao acessar os favoritos' });
  });
});

describe('GET /api/favorites', () => {
  const rec = (id: number, addedAt: string, rating: FavoriteRecord['rating'] = { value: 'L', source: 'BR' }): FavoriteRecord =>
    ({ id, title: `Filme ${id}`, year: 2000, posterPath: '/s.jpg', backdropPath: null, rating, addedAt });
  const list = async (query = '?mode=casal', opts: { code?: string | null } = {}) => {
    const code = opts.code === undefined ? CODE : opts.code;
    return favorites(
      new Request(`http://localhost/api/favorites${query}`, { headers: { ...(await signIn()), ...(code === null ? {} : { 'X-House-Code': code }) } }),
      { params: {} } as never,
    );
  };
  const providersBody = { 'watch/providers': { results: { BR: { flatrate: [{ provider_id: 8, provider_name: 'Netflix', logo_path: null }] } } } };

  afterEach(() => { delete process.env.FAVORITES_BUDGET_MS; });

  test('casal: ordena por addedAt decrescente, providers atuais e writable true', async () => {
    MOVIES['10'] = { ...MOVIES['10'], ...providersBody };
    await store.put('casal', rec(10, '2026-01-01T00:00:00.000Z'));
    await store.put('casal', rec(20, '2026-02-01T00:00:00.000Z', { value: '16', source: 'BR' }));
    const res = await list();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.writable).toBe(true);
    expect(body.results.map((r: { id: number }) => r.id)).toEqual([20, 10]);
    expect(body.results[1].providers.flatrate[0].id).toBe(8);
    expect(body.results[1].stale).toBeUndefined();
    delete (MOVIES['10'] as Record<string, unknown>)['watch/providers'];
  });

  test('sem HOUSE_CODE → 200 e writable false; não exige código', async () => {
    delete process.env.HOUSE_CODE;
    await store.put('casal', rec(10, '2026-01-01T00:00:00.000Z'));
    const res = await list('?mode=casal', { code: null });
    expect(res.status).toBe(200);
    expect((await res.json()).writable).toBe(false);
    process.env.HOUSE_CODE = CODE;
    expect((await (await list('?mode=casal', { code: null })).json()).writable).toBe(true);
  });

  test('TMDB 500 → cartão stale do registro guardado', async () => {
    await store.put('casal', rec(77, '2026-01-01T00:00:00.000Z', { value: '14', source: 'BR' }));
    const res = await list();
    expect(res.status).toBe(200);
    const [c] = (await res.json()).results;
    expect(c).toMatchObject({
      id: 77, title: 'Filme 77', year: 2000, posterPath: '/s.jpg', voteAverage: 0, runtime: null, isHouse: false,
      providers: { flatrate: [], rent: [], buy: [] }, rating: { value: '14', source: 'BR' }, stale: true,
      addedAt: '2026-01-01T00:00:00.000Z',
    });
  });

  test('Família ageLimit=12: oculta 16 (normal e stale) sem apagar; stale L aparece', async () => {
    await store.put('familia', rec(20, '2026-01-01T00:00:00.000Z', { value: '16', source: 'BR' }));
    await store.put('familia', rec(88, '2026-01-02T00:00:00.000Z', { value: '16', source: 'BR' }));
    await store.put('familia', rec(99, '2026-01-03T00:00:00.000Z', { value: 'L', source: 'BR' }));
    const res = await list('?mode=familia&ageLimit=12');
    expect((await res.json()).results.map((r: { id: number }) => r.id)).toEqual([99]);
    expect((await store.list('familia')).length).toBe(3);
  });

  test('orçamento: filme que não responde vira stale, o outro segue normal', async () => {
    process.env.FAVORITES_BUDGET_MS = '50';
    await store.put('casal', rec(10, '2026-01-01T00:00:00.000Z'));
    await store.put('casal', rec(20, '2026-01-02T00:00:00.000Z'));
    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      const u = new URL(String(input));
      if (u.pathname.endsWith('/movie/20')) return new Promise<Response>(() => {});
      return Promise.resolve(Response.json(MOVIES['10']));
    }) as typeof fetch;
    const body = await (await list()).json();
    const by = Object.fromEntries(body.results.map((r: { id: number }) => [r.id, r]));
    expect(by[20].stale).toBe(true);
    expect(by[10].stale).toBeUndefined();
  });

  test('mode inválido → 400', async () => {
    expect((await list('?mode=amigos')).status).toBe(400);
  });

  test('falha do store → 502', async () => {
    vi.spyOn(store, 'list').mockRejectedValue(new Error('blobs'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await list();
    expect(res.status).toBe(502);
    expect(typeof (await res.json()).error).toBe('string');
  });
});

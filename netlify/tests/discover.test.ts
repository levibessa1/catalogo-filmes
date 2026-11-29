import { afterEach, beforeEach, vi } from 'vitest';
import handler from '../functions/discover.mts';
import { clearCache } from '../lib/tmdb';
import { signIn } from './session-cookie';

type Page = { ids: number[]; total_pages: number };

/** Mock do TMDB: páginas do discover + detalhes por id (providers BR flatrate). */
function mockTmdb(pages: Record<number, Page>, providerOf: Record<number, number[]>, status = 200) {
  const calls: { url: URL; auth: string | null }[] = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push({ url, auth: new Headers(init?.headers).get('Authorization') });
    if (status !== 200) return new Response('{}', { status });
    if (url.pathname === '/3/discover/movie') {
      const page = pages[Number(url.searchParams.get('page'))] ?? { ids: [], total_pages: 1 };
      return Response.json({ page: 1, total_pages: page.total_pages, results: page.ids.map((id) => ({ id })) });
    }
    const id = Number(url.pathname.split('/').pop());
    return Response.json({
      id, title: `F${id}`, release_date: '2020-01-01', poster_path: null, vote_average: 7, runtime: 90,
      release_dates: { results: [{ iso_3166_1: 'BR', release_dates: [{ certification: 'L' }] }] },
      'watch/providers': { results: { BR: { flatrate: (providerOf[id] ?? []).map((p) => ({ provider_id: p, provider_name: 'X', logo_path: null })) } } },
    });
  }) as typeof fetch;
  return calls;
}

const req = async (q = '') => new Request(`http://localhost/api/discover?${q}`, { headers: await signIn() });
const discoverCalls = (calls: { url: URL }[]) => calls.filter((c) => c.url.pathname === '/3/discover/movie');

beforeEach(() => { process.env.TMDB_TOKEN = 't'; clearCache(); });
afterEach(() => { vi.restoreAllMocks(); });

test('filtra os que não passam e calcula nextPage', async () => {
  const calls = mockTmdb({ 1: { ids: [1, 2, 3], total_pages: 3 } }, { 1: [8], 2: [337], 3: [119] });
  const res = await handler(await req(), {} as never);
  const body = await res.json();
  expect(res.status).toBe(200);
  expect(body.results.map((c: { id: number }) => c.id)).toEqual([1, 3]);
  expect(body.nextPage).toBeNull(); // varreu páginas 1..3 (vazias depois) sem juntar 20
  expect(calls.every((c) => c.auth === 'Bearer t')).toBe(true);
  expect(JSON.stringify(body)).not.toContain('Bearer');
});

test('varre a página seguinte quando a primeira não tem válidos', async () => {
  const calls = mockTmdb({ 1: { ids: [1], total_pages: 2 }, 2: { ids: [2], total_pages: 2 } }, { 2: [8] });
  const body = await (await handler(await req(), {} as never)).json();
  expect(body.results.map((c: { id: number }) => c.id)).toEqual([2]);
  expect(discoverCalls(calls).map((c) => c.url.searchParams.get('page'))).toEqual(['1', '2']);
  expect(body.nextPage).toBeNull();
});

test('no máximo 5 páginas do discover por requisição', async () => {
  const pages = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i + 1, { ids: [100 + i], total_pages: 10 }]));
  const calls = mockTmdb(pages, {});
  const body = await (await handler(await req(), {} as never)).json();
  expect(discoverCalls(calls)).toHaveLength(5);
  expect(body.nextPage).toBe(6);
});

test('para ao juntar 20 sem cortar a página do TMDB e avança', async () => {
  const p1 = Array.from({ length: 15 }, (_, i) => i + 1);
  const p2 = Array.from({ length: 10 }, (_, i) => i + 101);
  const calls = mockTmdb({ 1: { ids: p1, total_pages: 4 }, 2: { ids: p2, total_pages: 4 } },
    Object.fromEntries([...p1, ...p2].map((id) => [id, [8]])));
  const body = await (await handler(await req('page=1'), {} as never)).json();
  expect(body.results).toHaveLength(25);
  expect(body.nextPage).toBe(3);
  expect(discoverCalls(calls)).toHaveLength(2);
});

test('filtro inválido => 400', async () => {
  mockTmdb({}, {});
  expect((await handler(await req('mode=x'), {} as never)).status).toBe(400);
});

test('page inválida => 400', async () => {
  mockTmdb({}, {});
  expect((await handler(await req('page=0'), {} as never)).status).toBe(400);
});

test('TMDB com erro => 502', async () => {
  mockTmdb({}, {}, 500);
  const res = await handler(await req(), {} as never);
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual({ error: 'Falha ao consultar o TMDB' });
});

test('sem TMDB_TOKEN => 500', async () => {
  delete process.env.TMDB_TOKEN;
  mockTmdb({}, {});
  const res = await handler(await req(), {} as never);
  expect(res.status).toBe(500);
  expect(await res.json()).toEqual({ error: 'Servidor sem TMDB_TOKEN' });
});

test('um detalhe com erro (404/429) é pulado, não derruba a página', async () => {
  mockTmdb({ 1: { ids: [1, 2, 3], total_pages: 1 } }, { 1: [8], 2: [8], 3: [8] });
  const base = globalThis.fetch;
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) =>
    String(input).includes('/movie/2?') ? new Response('{}', { status: 404 }) : base(input, init)) as typeof fetch;
  const res = await handler(await req(), {} as never);
  expect(res.status).toBe(200);
  expect((await res.json()).results.map((c: { id: number }) => c.id)).toEqual([1, 3]);
});

test('chamadas ao TMDB têm timeout', async () => {
  const calls = mockTmdb({ 1: { ids: [], total_pages: 1 } }, {});
  void calls;
  await handler(await req(), {} as never);
  const init = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0][1] as RequestInit;
  expect(init.signal).toBeInstanceOf(AbortSignal);
});

test('no máximo 8 detalhes em paralelo', async () => {
  const ids = Array.from({ length: 20 }, (_, i) => i + 1);
  mockTmdb({ 1: { ids, total_pages: 1 } }, {});
  const base = globalThis.fetch;
  let active = 0;
  let peak = 0;
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const isDetail = /\/movie\/\d+\?/.test(String(input));
    if (isDetail) { active++; peak = Math.max(peak, active); await new Promise((r) => setTimeout(r, 2)); }
    try { return await base(input, init); } finally { if (isDetail) active--; }
  }) as typeof fetch;
  await handler(await req(), {} as never);
  expect(peak).toBeLessThanOrEqual(8);
  expect(peak).toBeGreaterThan(1);
});

test('recent=1 manda as datas ao TMDB', async () => {
  const calls = mockTmdb({ 1: { ids: [1], total_pages: 1 } }, { 1: [8] });
  await handler(await req('recent=1'), {} as never);
  expect(discoverCalls(calls)[0].url.searchParams.has('primary_release_date.gte')).toBe(true);
});
test('recent inválido → 400', async () => {
  mockTmdb({}, {});
  expect((await handler(await req('recent=talvez'), {} as never)).status).toBe(400);
});

test('recent=1 varre no máximo 2 páginas do discover', async () => {
  const pages = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i + 1, { ids: [100 + i], total_pages: 10 }]));
  const calls = mockTmdb(pages, {});
  const body = await (await handler(await req('recent=1'), {} as never)).json();
  expect(discoverCalls(calls)).toHaveLength(2);
  expect(body.nextPage).toBe(3);
});

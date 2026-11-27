import { afterEach, beforeEach, vi } from 'vitest';
import { clearCache, tmdbGet } from './tmdb';

beforeEach(() => { process.env.TMDB_TOKEN = 't'; clearCache(); });
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

test('pedidos iguais em andamento viram uma chamada só', async () => {
  const fetchMock = vi.fn(async () => { await new Promise((r) => setTimeout(r, 5)); return Response.json({ ok: 1 }); });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  const [a, b] = await Promise.all([tmdbGet('/movie/1'), tmdbGet('/movie/1')]);
  expect(a).toEqual({ ok: 1 });
  expect(b).toEqual({ ok: 1 });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test('429 tenta de novo uma vez', async () => {
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(new Response('{}', { status: 429, headers: { 'Retry-After': '0' } }))
    .mockResolvedValueOnce(Response.json({ ok: 2 }));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  expect(await tmdbGet('/movie/2')).toEqual({ ok: 2 });
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

test('erro não fica preso no cache de pedidos em andamento', async () => {
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(new Response('{}', { status: 500 }))
    .mockResolvedValueOnce(Response.json({ ok: 3 }));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  await expect(tmdbGet('/movie/3')).rejects.toThrow();
  expect(await tmdbGet('/movie/3')).toEqual({ ok: 3 });
});

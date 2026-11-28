import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_FILTERS } from '../shared/config';
import type { Filters } from '../shared/types';
import { addFavorite, ApiError, fetchFavorites, removeFavorite, searchMovies } from './api';

const casal: Filters = { ...DEFAULT_FILTERS, mode: 'casal', houseProviderIds: [8, 119] };
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

describe('favoritos', () => {
  it('addFavorite faz PUT com cabeçalho e sem code na query', async () => {
    fetchMock.mockResolvedValue(json(200, { ok: true }));
    await addFavorite(casal, 10, 'lareira42');
    const [url, init] = fetchMock.mock.calls[0];
    const u = new URL(url, 'http://x');
    expect(u.pathname).toBe('/api/favorites/casal/10');
    expect([...u.searchParams.keys()].sort()).toEqual(['ageLimit', 'house', 'mode']);
    expect(u.searchParams.has('code')).toBe(false);
    expect(init.method).toBe('PUT');
    expect(init.headers['X-House-Code']).toBe('lareira42');
  });

  it('removeFavorite faz DELETE com cabeçalho', async () => {
    fetchMock.mockResolvedValue(json(200, { ok: true }));
    await removeFavorite(casal, 10, 'lareira42');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('/api/favorites/casal/10?');
    expect(init.method).toBe('DELETE');
    expect(init.headers['X-House-Code']).toBe('lareira42');
  });

  it('401 vira ApiError com status 401', async () => {
    fetchMock.mockResolvedValue(json(401, { error: 'Código inválido' }));
    const err = await addFavorite(casal, 1, 'x').catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(401);
    expect(err.message).toBe('Código inválido');
  });

  it('sem conexão: status null', async () => {
    fetchMock.mockRejectedValue(new TypeError('fail'));
    const err = await fetchFavorites(casal).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBeNull();
  });

  it('fetchFavorites envia só mode, house e ageLimit', async () => {
    fetchMock.mockResolvedValue(json(200, { results: [], writable: true }));
    await fetchFavorites(casal);
    const u = new URL(fetchMock.mock.calls[0][0], 'http://x');
    expect(u.pathname).toBe('/api/favorites');
    expect([...u.searchParams.keys()].sort()).toEqual(['ageLimit', 'house', 'mode']);
  });
});

describe('searchMovies', () => {
  it('monta q e mode e repassa o signal', async () => {
    fetchMock.mockResolvedValue(json(200, { results: [] }));
    const ctl = new AbortController();
    await searchMovies(casal, 'amelie', ctl.signal);
    const [url, init] = fetchMock.mock.calls[0];
    const u = new URL(url, 'http://x');
    expect(u.pathname).toBe('/api/search');
    expect(u.searchParams.get('q')).toBe('amelie');
    expect(u.searchParams.get('mode')).toBe('casal');
    expect([...u.searchParams.keys()].sort()).toEqual(['ageLimit', 'house', 'mode', 'q']);
    expect(init.signal).toBe(ctl.signal);
  });
});

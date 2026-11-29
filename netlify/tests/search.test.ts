import { afterEach, beforeEach, vi } from 'vitest';
import search from '../functions/search.mts';
import { clearCache } from '../lib/tmdb';
import { signIn } from './session-cookie';

const cert = (c?: string) => ({ results: c ? [{ iso_3166_1: 'BR', release_dates: [{ certification: c }] }] : [] });
const DETAILS: Record<string, object> = {
  '1': { id: 1, title: 'Amélie', release_date: '2001-04-25', poster_path: '/a.jpg', vote_average: 4, release_dates: cert('16') },
  '2': { id: 2, title: 'Amélie Kids', release_date: '2010-01-01', poster_path: null, vote_average: 7, release_dates: cert('L') },
  '3': { id: 3, title: 'Sem Nota', release_date: '2012-01-01', poster_path: null, vote_average: 6, release_dates: cert() },
};
let urls: URL[];

beforeEach(() => {
  process.env.TMDB_TOKEN = 't';
  clearCache();
  urls = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
    const u = new URL(String(input));
    urls.push(u);
    if (u.pathname.endsWith('/search/movie')) return Response.json({ results: [{ id: 1 }, { id: 99 }, { id: 2 }, { id: 3 }] });
    const m = u.pathname.match(/\/movie\/(\d+)$/);
    const body = m && DETAILS[m[1]];
    return body ? Response.json(body) : new Response('{}', { status: 404 });
  }) as typeof fetch;
});
afterEach(() => vi.restoreAllMocks());

const get = async (q: string) => search(new Request(`http://localhost/api/search${q}`, { headers: await signIn() }), {} as never);
const ids = async (res: Response) => (await res.json()).results.map((r: { id: number }) => r.id);

describe('GET /api/search', () => {
  test('q curto ou longo demais → 400', async () => {
    expect((await get('?q=%20a%20')).status).toBe(400);
    expect((await get(`?q=${'a'.repeat(101)}`)).status).toBe(400);
    expect((await get('')).status).toBe(400);
  });

  test('chama /search/movie com os parâmetros, mantém a ordem e pula detalhe que falha', async () => {
    const res = await get('?q=amelie&mode=casal');
    expect(res.status).toBe(200);
    const s = urls.find((u) => u.pathname.endsWith('/search/movie'))!;
    expect(s.searchParams.get('query')).toBe('amelie');
    expect(s.searchParams.get('language')).toBe('pt-BR');
    expect(s.searchParams.get('include_adult')).toBe('false');
    expect(s.searchParams.get('page')).toBe('1');
    expect(await ids(res)).toEqual([1, 2, 3]);
  });

  test('Família ageLimit=12 esconde 16 e sem classificação', async () => {
    expect(await ids(await get('?q=amelie&mode=familia&ageLimit=12'))).toEqual([2]);
  });

  test('não aplica nota mínima (vote_average 4 aparece)', async () => {
    const body = await (await get('?q=amelie&mode=casal&minRating=8')).json();
    expect(body.results[0]).toMatchObject({ id: 1, voteAverage: 4 });
  });
});

import { afterEach, beforeEach, vi } from 'vitest';
import movie from '../functions/movie.mts';
import meta from '../functions/meta.mts';
import { clearCache } from '../lib/tmdb';
import { signIn } from './session-cookie';

const calls: URL[] = [];
function mockFetch(route: (url: URL) => Response) {
  calls.length = 0;
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    calls.push(url);
    return route(url);
  }) as typeof fetch;
}

const movieJson = (videos: { site: string; type: string; key: string; iso_639_1: string | null }[]) => ({
  id: 10, title: 'Paddington 2', release_date: '2017-11-10', poster_path: '/p.jpg', vote_average: 7.5, runtime: 103,
  overview: 'Urso simpático.', genres: [{ id: 16, name: 'Animação' }, { id: 10751, name: 'Família' }],
  release_dates: { results: [{ iso_3166_1: 'BR', release_dates: [{ certification: 'L' }] }] },
  'watch/providers': { results: { BR: { link: 'https://www.themoviedb.org/movie/10/watch?locale=BR', flatrate: [{ provider_id: 8, provider_name: 'Netflix', logo_path: '/n.png' }] } } },
  videos: { results: videos },
});

const movieReq = async (id: string) => new Request(`http://localhost/api/movie/${id}?house=8`, { headers: await signIn() });
const ctx = (id: string) => ({ params: { id } }) as never;

beforeEach(() => { process.env.TMDB_TOKEN = 't'; clearCache(); });
afterEach(() => { vi.restoreAllMocks(); });

describe('/api/movie/:id', () => {
  test('monta MovieDetail com trailer em pt preferido', async () => {
    mockFetch(() => Response.json(movieJson([
      { site: 'YouTube', type: 'Trailer', key: 'EN1', iso_639_1: 'en' },
      { site: 'YouTube', type: 'Trailer', key: 'PT1', iso_639_1: 'pt' },
    ])));
    const res = await movie(await movieReq('10'), ctx('10'));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body).toMatchObject({
      id: 10, title: 'Paddington 2', overview: 'Urso simpático.', genres: ['Animação', 'Família'],
      trailerUrl: 'https://www.youtube.com/watch?v=PT1',
      tmdbUrl: 'https://www.themoviedb.org/movie/10',
      justWatchUrl: 'https://www.themoviedb.org/movie/10/watch?locale=BR',
      isHouse: true, rating: { value: 'L', source: 'BR' },
    });
    const q = calls[0].searchParams;
    expect(q.get('append_to_response')).toBe('release_dates,watch/providers,videos');
    expect(q.get('include_video_language')).toBe('pt,en,null');
  });

  test('sem trailer do YouTube => null; teaser não conta', async () => {
    mockFetch(() => Response.json(movieJson([{ site: 'YouTube', type: 'Teaser', key: 'T', iso_639_1: 'pt' }])));
    expect((await (await movie(await movieReq('10'), ctx('10'))).json()).trailerUrl).toBeNull();
  });

  test('id inválido => 400', async () => {
    mockFetch(() => Response.json({}));
    expect((await movie(await movieReq('abc'), ctx('abc'))).status).toBe(400);
  });

  test('TMDB 404 => 404', async () => {
    mockFetch(() => new Response('{}', { status: 404 }));
    expect((await movie(await movieReq('999'), ctx('999'))).status).toBe(404);
  });
});

describe('/api/meta', () => {
  test('providers por display_priority e gêneros', async () => {
    mockFetch((url) => {
      if (url.pathname === '/3/watch/providers/movie') {
        expect(url.searchParams.get('watch_region')).toBe('BR');
        return Response.json({ results: [
          { provider_id: 119, provider_name: 'Prime Video', logo_path: '/a.png', display_priorities: { BR: 2 }, display_priority: 2 },
          { provider_id: 8, provider_name: 'Netflix', logo_path: '/n.png', display_priorities: { BR: 1 }, display_priority: 1 },
        ] });
      }
      return Response.json({ genres: [{ id: 16, name: 'Animação' }] });
    });
    const body = await (await meta(new Request('http://localhost/api/meta', { headers: await signIn() }), {} as never)).json();
    expect(body).toEqual({
      providers: [{ id: 8, name: 'Netflix', logoPath: '/n.png' }, { id: 119, name: 'Prime Video', logoPath: '/a.png' }],
      genres: [{ id: 16, name: 'Animação' }],
    });
  });
});

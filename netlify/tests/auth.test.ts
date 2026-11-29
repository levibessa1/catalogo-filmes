import { afterEach, beforeEach, vi } from 'vitest';
import discover from '../functions/discover.mts';
import favorites from '../functions/favorites.mts';
import login, { config as loginConfig } from '../functions/login.mts';
import meta from '../functions/meta.mts';
import movie from '../functions/movie.mts';
import search from '../functions/search.mts';
import session from '../functions/session.mts';
import { config as favoritesConfig } from '../functions/favorites.mts';

const PASSWORD = 'senha-de-teste';
const ctx = { params: {} } as never;

beforeEach(() => {
  process.env.SITE_PASSWORD = PASSWORD;
  process.env.SESSION_SECRET = 's'.repeat(32);
  process.env.TMDB_TOKEN = 't';
  globalThis.fetch = vi.fn() as typeof fetch;
});
afterEach(() => {
  delete process.env.SITE_PASSWORD;
  delete process.env.SESSION_SECRET;
  delete process.env.NETLIFY_DEV;
  vi.restoreAllMocks();
});

const post = (body: string, type = 'application/json') =>
  login(new Request('https://site.test/api/login', { method: 'POST', headers: { 'Content-Type': type }, body }));
const cookiePair = (res: Response) => res.headers.get('Set-Cookie')!.split(';')[0];
const sessionReq = (method: string, cookie?: string) =>
  session(new Request('https://site.test/api/session', { method, headers: cookie ? { cookie } : {} }));

describe('POST /api/login', () => {
  test('senha certa → cookie HttpOnly, Secure e SameSite=Strict', async () => {
    const res = await post(JSON.stringify({ password: PASSWORD }));
    expect(res.status).toBe(200);
    const cookie = res.headers.get('Set-Cookie')!;
    expect(cookie).toMatch(/^__Host-sessao=[^;]+; /);
    for (const attr of ['Path=/', 'HttpOnly', 'Secure', 'SameSite=Strict', 'Max-Age=604800']) {
      expect(cookie).toContain(attr);
    }
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
  });

  test('o cookie recebido abre a sessão', async () => {
    const res = await post(JSON.stringify({ password: PASSWORD }));
    expect((await sessionReq('GET', cookiePair(res))).status).toBe(200);
  });

  test('senha errada → 401 sem cookie', async () => {
    const res = await post(JSON.stringify({ password: 'errada' }));
    expect(res.status).toBe(401);
    expect(res.headers.get('Set-Cookie')).toBeNull();
  });

  test.each(['', 'não é json', 'null', '{}', '{"password":123}', JSON.stringify({ password: 'x'.repeat(2000) })])(
    'corpo inválido %# → 400',
    async (body) => {
      expect((await post(body)).status).toBe(400);
    },
  );

  test('exige JSON (formulário de outro site não passa)', async () => {
    expect((await post(`password=${PASSWORD}`, 'application/x-www-form-urlencoded')).status).toBe(415);
  });

  test('só aceita POST', async () => {
    expect((await login(new Request('https://site.test/api/login'))).status).toBe(405);
  });

  test('sem configuração no servidor → 503', async () => {
    delete process.env.SESSION_SECRET;
    expect((await post(JSON.stringify({ password: PASSWORD }))).status).toBe(503);
  });

  test('no netlify dev (http) o cookie dispensa Secure', async () => {
    process.env.NETLIFY_DEV = 'true';
    const res = await post(JSON.stringify({ password: PASSWORD }));
    const cookie = res.headers.get('Set-Cookie')!;
    expect(cookie).toMatch(/^sessao=/);
    expect(cookie).not.toContain('Secure');
    expect((await sessionReq('GET', cookiePair(res))).status).toBe(200);
  });

  test('limita tentativas por IP', () => {
    expect(loginConfig.rateLimit).toEqual({ windowLimit: 5, windowSize: 180, aggregateBy: ['ip', 'domain'] });
  });
});

describe('/api/session', () => {
  test('GET sem cookie → 401', async () => {
    expect((await sessionReq('GET')).status).toBe(401);
  });

  test('DELETE apaga o cookie, mesmo sem sessão válida', async () => {
    const res = await sessionReq('DELETE');
    expect(res.status).toBe(200);
    expect(res.headers.get('Set-Cookie')).toMatch(/^__Host-sessao=; .*Max-Age=0/);
  });

  test('outro método → 405', async () => {
    expect((await sessionReq('PUT')).status).toBe(405);
  });
});

describe('API fechada sem sessão', () => {
  test.each([
    ['discover', discover, 'GET', '/api/discover'],
    ['search', search, 'GET', '/api/search?q=up'],
    ['meta', meta, 'GET', '/api/meta'],
    ['movie', movie, 'GET', '/api/movie/10'],
    ['favorites (lista)', favorites, 'GET', '/api/favorites?mode=casal'],
    ['favorites (gravação)', favorites, 'PUT', '/api/favorites/casal/10'],
  ] as const)('%s → 401 sem tocar no TMDB', async (_name, handler, method, path) => {
    const res = await handler(new Request(`https://site.test${path}`, { method }), ctx);
    expect(res.status).toBe(401);
    expect((await res.json()).code).toBe('session');
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  test('favoritos limitam tentativas do código da casa por IP', () => {
    expect(favoritesConfig.rateLimit).toEqual({ windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] });
  });
});

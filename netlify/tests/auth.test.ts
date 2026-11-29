import { afterEach, beforeEach, vi } from 'vitest';
import { memoryAuth, setAuthProviderForTests, type AuthProvider } from '../lib/auth-provider';
import { signIn } from './session-cookie';
import discover from '../functions/discover.mts';
import favorites from '../functions/favorites.mts';
import login, { config as loginConfig } from '../functions/login.mts';
import meta from '../functions/meta.mts';
import movie from '../functions/movie.mts';
import search from '../functions/search.mts';
import session from '../functions/session.mts';
import { config as favoritesConfig } from '../functions/favorites.mts';

const PASSWORD = 'senha-certa';
const EMAIL = 'levi@casa.br';
const ctx = { params: {} } as never;
let auth: AuthProvider;

beforeEach(() => {
  process.env.SUPABASE_URL = 'https://supabase.test';
  process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_teste';
  process.env.TMDB_TOKEN = 't';
  auth = memoryAuth({ [EMAIL]: PASSWORD });
  setAuthProviderForTests(auth);
  globalThis.fetch = vi.fn() as typeof fetch;
});
afterEach(() => {
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_PUBLISHABLE_KEY;
  delete process.env.NETLIFY_DEV;
  setAuthProviderForTests(null);
  vi.restoreAllMocks();
});

const post = (body: string, type = 'application/json') =>
  login(new Request('https://site.test/api/login', { method: 'POST', headers: { 'Content-Type': type }, body }));
const credentials = (email: unknown, password: unknown = PASSWORD) => post(JSON.stringify({ email, password }));
const cookieHeader = (res: Response) => res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
const sessionReq = (method: string, cookie?: string) =>
  session(new Request('https://site.test/api/session', { method, headers: cookie ? { cookie } : {} }));

describe('POST /api/login', () => {
  test('login certo → 200, dois cookies seguros, corpo sem token', async () => {
    const res = await credentials(EMAIL);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    const cookies = res.headers.getSetCookie();
    expect(cookies).toHaveLength(2);
    expect(cookies[0]).toMatch(/^__Host-sessao=[^;]+; /);
    expect(cookies[1]).toMatch(/^__Host-renova=[^;]+; /);
    for (const c of cookies) {
      for (const attr of ['Path=/', 'HttpOnly', 'Secure', 'SameSite=Strict', 'Max-Age=604800']) expect(c).toContain(attr);
    }
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
  });

  test('os cookies recebidos abrem a sessão', async () => {
    const res = await credentials(EMAIL);
    expect((await sessionReq('GET', cookieHeader(res))).status).toBe(200);
  });

  test('e-mail é normalizado (espaços e maiúsculas)', async () => {
    expect((await credentials(' Levi@Casa.BR ')).status).toBe(200);
  });

  test('senha errada e e-mail inexistente → 401 com o mesmo corpo, sem cookie', async () => {
    const wrong = await credentials(EMAIL, 'errada');
    const unknown = await credentials('ninguem@casa.br');
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(await wrong.json()).toEqual({ error: 'E-mail ou senha incorretos', code: 'credentials' });
    expect(await unknown.json()).toEqual({ error: 'E-mail ou senha incorretos', code: 'credentials' });
    expect(wrong.headers.getSetCookie()).toEqual([]);
    expect(unknown.headers.getSetCookie()).toEqual([]);
  });

  test.each([
    ['sem @', 'levi.casa.br', PASSWORD],
    ['e-mail vazio', '', PASSWORD],
    ['e-mail com 255 caracteres', `${'a'.repeat(247)}@casa.br`, PASSWORD],
    ['e-mail que não é texto', 123, PASSWORD],
    ['senha com 201 caracteres', EMAIL, 'x'.repeat(201)],
    ['senha vazia', EMAIL, ''],
    ['senha que não é texto', EMAIL, 123],
  ])('%s → 400', async (_name, email, password) => {
    const res = await credentials(email, password);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Informe e-mail e senha' });
  });

  test.each(['', 'não é json', 'null', '{}'])('corpo inválido %# → 400', async (body) => {
    expect((await post(body)).status).toBe(400);
  });

  test('exige JSON (formulário de outro site não passa)', async () => {
    expect((await post(`email=${EMAIL}&password=${PASSWORD}`, 'application/x-www-form-urlencoded')).status).toBe(415);
  });

  test('só aceita POST', async () => {
    expect((await login(new Request('https://site.test/api/login'))).status).toBe(405);
  });

  test('sem configuração do Supabase no servidor → 503', async () => {
    delete process.env.SUPABASE_URL;
    expect((await credentials(EMAIL)).status).toBe(503);
  });

  test('Supabase fora do ar → 502', async () => {
    setAuthProviderForTests({ ...auth, signIn: async () => { throw new Error('supabase fora'); } });
    const res = await credentials(EMAIL);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'Não deu para entrar agora' });
    expect(res.headers.getSetCookie()).toEqual([]);
  });

  test('no netlify dev (http) os cookies dispensam prefixo e Secure', async () => {
    process.env.NETLIFY_DEV = 'true';
    const res = await credentials(EMAIL);
    const cookies = res.headers.getSetCookie();
    expect(cookies[0]).toMatch(/^sessao=/);
    expect(cookies[1]).toMatch(/^renova=/);
    for (const c of cookies) expect(c).not.toContain('Secure');
    expect((await sessionReq('GET', cookieHeader(res))).status).toBe(200);
  });

  test('limita tentativas por IP', () => {
    expect(loginConfig.rateLimit).toEqual({ windowLimit: 5, windowSize: 180, aggregateBy: ['ip', 'domain'] });
  });
});

describe('/api/session', () => {
  test('GET sem cookie → 401 session', async () => {
    const res = await sessionReq('GET');
    expect(res.status).toBe(401);
    expect((await res.json()).code).toBe('session');
  });

  test('GET com sessão → ok e e-mail', async () => {
    const res = await sessionReq('GET', (await signIn('outra@casa.br')).cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, email: 'outra@casa.br' });
  });

  test('GET com access vencido e refresh válido → ok e cookies renovados', async () => {
    const t = (await auth.signIn(EMAIL, PASSWORD))!;
    const res = await sessionReq('GET', `__Host-sessao=vencido; __Host-renova=${t.refreshToken}`);
    expect(res.status).toBe(200);
    expect(res.headers.getSetCookie()).toHaveLength(2);
  });

  test('DELETE encerra a sessão deste aparelho e apaga os dois cookies', async () => {
    const t = (await auth.signIn(EMAIL, PASSWORD))!;
    const res = await sessionReq('DELETE', `__Host-sessao=${t.accessToken}; __Host-renova=${t.refreshToken}`);
    expect(res.status).toBe(200);
    const cookies = res.headers.getSetCookie();
    expect(cookies).toHaveLength(2);
    expect(cookies[0]).toMatch(/^__Host-sessao=; .*Max-Age=0/);
    expect(cookies[1]).toMatch(/^__Host-renova=; .*Max-Age=0/);
    expect(await auth.verify(t.accessToken)).toBeNull();
  });

  test('DELETE chama signOut(access, "local")', async () => {
    const signOut = vi.fn(async () => undefined);
    setAuthProviderForTests({ ...auth, signOut });
    await sessionReq('DELETE', '__Host-sessao=abc; __Host-renova=def');
    expect(signOut).toHaveBeenCalledWith('abc', 'local');
  });

  test('DELETE com signOut lançando ainda apaga os cookies e responde 200', async () => {
    setAuthProviderForTests({ ...auth, signOut: async () => { throw new Error('supabase fora'); } });
    const res = await sessionReq('DELETE', '__Host-sessao=abc; __Host-renova=def');
    expect(res.status).toBe(200);
    expect(res.headers.getSetCookie()).toHaveLength(2);
  });

  test('DELETE sem sessão também apaga os cookies', async () => {
    const res = await sessionReq('DELETE');
    expect(res.status).toBe(200);
    expect(res.headers.getSetCookie()[0]).toMatch(/Max-Age=0/);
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

  test('favoritos limitam as requisições por IP (60 por minuto)', () => {
    expect(favoritesConfig.rateLimit).toEqual({ windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] });
  });
});

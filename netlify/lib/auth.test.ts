import { afterEach, beforeEach } from 'vitest';
import { protect, readTokens, SESSION_SECONDS, sessionCookies, withCookies } from './auth';
import { memoryAuth, setAuthProviderForTests, type AuthProvider } from './auth-provider';

const tokens = { accessToken: 'at-1', refreshToken: 'rt-1' };

beforeEach(() => {
  process.env.SUPABASE_URL = 'https://supabase.test';
  process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_teste';
});
afterEach(() => {
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_PUBLISHABLE_KEY;
  delete process.env.NETLIFY_DEV;
  setAuthProviderForTests(null);
});

describe('sessionCookies', () => {
  test('dois cookies HttpOnly, Secure, SameSite=Strict, com prefixo __Host-', () => {
    const [access, refresh] = sessionCookies(tokens);
    expect(access).toMatch(/^__Host-sessao=at-1; /);
    expect(refresh).toMatch(/^__Host-renova=rt-1; /);
    for (const c of [access, refresh]) {
      for (const attr of ['Path=/', 'HttpOnly', 'Secure', 'SameSite=Strict', `Max-Age=${SESSION_SECONDS}`]) {
        expect(c).toContain(attr);
      }
    }
  });

  test('no netlify dev (http) sem prefixo e sem Secure', () => {
    process.env.NETLIFY_DEV = 'true';
    const [access, refresh] = sessionCookies(tokens);
    expect(access).toMatch(/^sessao=at-1; /);
    expect(refresh).toMatch(/^renova=rt-1; /);
    expect(access).not.toContain('Secure');
    expect(refresh).not.toContain('Secure');
  });

  test('null apaga os dois', () => {
    const [access, refresh] = sessionCookies(null);
    expect(access).toMatch(/^__Host-sessao=; .*Max-Age=0/);
    expect(refresh).toMatch(/^__Host-renova=; .*Max-Age=0/);
  });
});

test('readTokens lê os dois cookies no meio de outros', () => {
  const req = new Request('https://site.test/', { headers: { cookie: 'a=1; __Host-sessao=x; b=2; __Host-renova=y' } });
  expect(readTokens(req)).toEqual({ accessToken: 'x', refreshToken: 'y' });
  expect(readTokens(new Request('https://site.test/'))).toEqual({ accessToken: '', refreshToken: '' });
});

describe('protect', () => {
  let auth: AuthProvider;
  let seen: { email?: string; accessToken?: string };
  const handler = protect(async (_req, _ctx, session) => {
    seen = { email: session.user.email, accessToken: session.accessToken };
    return Response.json({ segredo: true });
  });
  const call = (cookie?: string) =>
    handler(new Request('https://site.test/api/x', { headers: cookie ? { cookie } : {} }), {} as never);
  const cookieOf = (t: { accessToken: string; refreshToken: string }) =>
    `__Host-sessao=${t.accessToken}; __Host-renova=${t.refreshToken}`;
  const setCookies = (res: Response) => res.headers.getSetCookie();

  beforeEach(async () => {
    seen = {};
    auth = memoryAuth({ 'a@casa.br': 'senha-de-teste' });
    setAuthProviderForTests(auth);
  });

  test('cookies definidos pelo handler vencem os da renovação', async () => {
    const t = (await auth.signIn('a@casa.br', 'senha-de-teste'))!;
    const own = protect(async () => withCookies(Response.json({}), ['__Host-sessao=novo; Path=/']));
    const res = await own(
      new Request('https://site.test/api/x', { headers: { cookie: `__Host-sessao=ruim; __Host-renova=${t.refreshToken}` } }),
      {} as never,
    );
    expect(setCookies(res)).toEqual(['__Host-sessao=novo; Path=/']);
  });

  test('access válido → roda com a sessão, sem Set-Cookie, sem cache compartilhado', async () => {
    const t = (await auth.signIn('a@casa.br', 'senha-de-teste'))!;
    const res = await call(cookieOf(t));
    expect(res.status).toBe(200);
    expect(seen).toEqual({ email: 'a@casa.br', accessToken: t.accessToken });
    expect(setCookies(res)).toEqual([]);
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
  });

  test('access inválido e refresh válido → renova: handler com access novo e dois Set-Cookie', async () => {
    const t = (await auth.signIn('a@casa.br', 'senha-de-teste'))!;
    const res = await call(cookieOf({ accessToken: 'vencido', refreshToken: t.refreshToken }));
    expect(res.status).toBe(200);
    expect(seen.accessToken).not.toBe(t.accessToken);
    expect(seen.accessToken).toMatch(/^at-/);
    const cookies = setCookies(res);
    expect(cookies).toHaveLength(2);
    expect(cookies[0]).toContain(`__Host-sessao=${seen.accessToken}`);
    expect(cookies[1]).toMatch(/^__Host-renova=rt-/);
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
  });

  test('duas chamadas em paralelo com o mesmo refresh → as duas passam', async () => {
    const t = (await auth.signIn('a@casa.br', 'senha-de-teste'))!;
    const cookie = cookieOf({ accessToken: 'vencido', refreshToken: t.refreshToken });
    const [r1, r2] = await Promise.all([call(cookie), call(cookie)]);
    expect([r1.status, r2.status]).toEqual([200, 200]);
    for (const res of [r1, r2]) {
      const cookies = setCookies(res);
      expect(cookies).toHaveLength(2);
      expect(cookies[0]).toMatch(/^__Host-sessao=at-/);
      expect(cookies[1]).toMatch(/^__Host-renova=rt-/);
    }
  });

  test('access e refresh inválidos → 401 session e apaga os dois cookies', async () => {
    const res = await call(cookieOf({ accessToken: 'falso', refreshToken: 'falso' }));
    expect(res.status).toBe(401);
    expect((await res.json()).code).toBe('session');
    const cookies = setCookies(res);
    expect(cookies).toHaveLength(2);
    for (const c of cookies) expect(c).toContain('Max-Age=0');
  });

  test('sem cookies → 401 session, sem rodar o conteúdo', async () => {
    const res = await call();
    expect(res.status).toBe(401);
    expect((await res.json()).code).toBe('session');
    expect(seen).toEqual({});
  });

  test.each(['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY'])('sem %s no servidor → 503 (fecha, não abre)', async (name) => {
    const t = (await auth.signIn('a@casa.br', 'senha-de-teste'))!;
    delete process.env[name];
    expect((await call(cookieOf(t))).status).toBe(503);
  });

  test('provedor fora do ar → 502, sem tratar como deslogado nem apagar cookies', async () => {
    setAuthProviderForTests({ ...auth, verify: async () => { throw new Error('supabase fora'); } });
    const res = await call(cookieOf(tokens));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'Não deu para falar com o servidor de login' });
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
    expect(setCookies(res)).toEqual([]);
    expect(seen).toEqual({});
  });
});

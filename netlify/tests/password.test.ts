import { afterEach, beforeEach, vi } from 'vitest';
import { getAuthProvider, setAuthProviderForTests, type AuthProvider } from '../lib/auth-provider';
import { signIn } from './session-cookie';
import password, { config } from '../functions/password.mts';
import session from '../functions/session.mts';

const OLD = 'senha-de-teste';
const NEW = 'senha-nova-123';
const EMAIL = 'teste@casa.br';
const ctx = { params: {} } as never;

const call = (body: unknown, cookie?: string, opts: { method?: string; type?: string } = {}) =>
  password(
    new Request('https://site.test/api/password', {
      method: opts.method ?? 'POST',
      headers: { 'Content-Type': opts.type ?? 'application/json', ...(cookie ? { cookie } : {}) },
      body: opts.method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    }),
    ctx,
  );
const sessionStatus = async (cookie: string) =>
  (await session(new Request('https://site.test/api/session', { headers: { cookie } }))).status;
const cookieHeader = (res: Response) => res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');

beforeEach(() => {
  process.env.TMDB_TOKEN = 't';
});
afterEach(() => {
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_PUBLISHABLE_KEY;
  setAuthProviderForTests(null);
  vi.restoreAllMocks();
});

async function twoSessions() {
  const a = await signIn();
  const b = await signIn();
  return { a: a.cookie, b: b.cookie };
}
function wrap(over: Partial<AuthProvider>) {
  const real = getAuthProvider();
  setAuthProviderForTests({ ...real, signIn: real.signIn, refresh: real.refresh, verify: real.verify, changePassword: real.changePassword, signOut: real.signOut, ...over } as AuthProvider);
}

describe('POST /api/password', () => {
  test('sucesso: 200, dois cookies, troca a senha e revoga a outra sessão', async () => {
    const { a, b } = await twoSessions();
    const res = await call({ currentPassword: OLD, newPassword: NEW }, a);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(res.headers.getSetCookie()).toHaveLength(2);
    const p = getAuthProvider();
    expect(await p.signIn(EMAIL, OLD)).toBeNull();
    expect(await p.signIn(EMAIL, NEW)).not.toBeNull();
    expect(await sessionStatus(b)).toBe(401);
    expect(await sessionStatus(cookieHeader(res))).toBe(200);
  });

  test('access expirado + refresh válido: os cookies da nova sessão prevalecem sobre os da renovação', async () => {
    const { a, b } = await twoSessions();
    const refresh = a.match(/__Host-renova=([^;]+)/)![1];
    const res = await call({ currentPassword: OLD, newPassword: NEW }, `__Host-sessao=expirado; __Host-renova=${refresh}`);
    expect(res.status).toBe(200);
    expect(res.headers.getSetCookie()).toHaveLength(2);
    expect(await sessionStatus(cookieHeader(res))).toBe(200);
    expect(await sessionStatus(b)).toBe(401);
  });

  test('sucesso mesmo se encerrar as outras sessões falhar', async () => {
    const { a } = await twoSessions();
    wrap({ signOut: async () => { throw new Error('fora'); } });
    const res = await call({ currentPassword: OLD, newPassword: NEW }, a);
    expect(res.status).toBe(200);
    expect(res.headers.getSetCookie()).toHaveLength(2);
    expect(JSON.stringify(await res.json())).not.toMatch(/token|sessao/i);
  });

  test('senha atual errada: 401 current-password, nada muda', async () => {
    const { a, b } = await twoSessions();
    const res = await call({ currentPassword: 'errada-errada', newPassword: NEW }, a);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Senha atual incorreta', code: 'current-password' });
    expect(await getAuthProvider().signIn(EMAIL, OLD)).not.toBeNull();
    expect(await sessionStatus(b)).toBe(200);
  });

  test.each([
    ['7 caracteres', { currentPassword: OLD, newPassword: '1234567' }],
    ['73 caracteres', { currentPassword: OLD, newPassword: 'a'.repeat(73) }],
    ['37 letras acentuadas (74 bytes)', { currentPassword: OLD, newPassword: 'é'.repeat(37) }],
    ['igual à atual', { currentPassword: OLD, newPassword: OLD }],
    ['sem campos', {}],
    ['atual vazia', { currentPassword: '', newPassword: NEW }],
    ['atual enorme', { currentPassword: 'a'.repeat(201), newPassword: NEW }],
    ['tipos errados', { currentPassword: 1, newPassword: 2 }],
  ])('400: %s, outra sessão continua', async (_n, body) => {
    const { a, b } = await twoSessions();
    const res = await call(body, a);
    expect(res.status).toBe(400);
    expect(typeof (await res.json()).error).toBe('string');
    expect(await sessionStatus(b)).toBe(200);
  });

  test('400: JSON inválido', async () => {
    const { a } = await twoSessions();
    expect((await call('{oops', a)).status).toBe(400);
  });

  test('400: weak vindo do provedor, outra sessão continua', async () => {
    const { a, b } = await twoSessions();
    wrap({ changePassword: async () => ({ status: 'weak' }) });
    const res = await call({ currentPassword: OLD, newPassword: NEW }, a);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Senha fraca: use letras e números' });
    expect(await sessionStatus(b)).toBe(200);
  });

  test('400: senha que apareceu em vazamentos tem mensagem própria', async () => {
    const { a } = await twoSessions();
    wrap({ changePassword: async () => ({ status: 'weak', pwned: true }) });
    const res = await call({ currentPassword: OLD, newPassword: NEW }, a);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Essa senha apareceu em vazamentos de dados; escolha outra.' });
  });

  test('aceita 36 letras acentuadas (72 bytes): o limite é em bytes', async () => {
    const { a } = await twoSessions();
    const res = await call({ currentPassword: OLD, newPassword: 'é'.repeat(36) }, a);
    expect(res.status).toBe(200);
  });

  test('400: same vindo do provedor', async () => {
    const { a } = await twoSessions();
    wrap({ changePassword: async () => ({ status: 'same' }) });
    expect((await call({ currentPassword: OLD, newPassword: NEW }, a)).status).toBe(400);
  });

  test('provedor fora do ar: 502', async () => {
    const { a } = await twoSessions();
    wrap({ changePassword: async () => { throw new Error('down'); } });
    const res = await call({ currentPassword: OLD, newPassword: NEW }, a);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'Não deu para trocar a senha agora' });
  });

  test('sem sessão: 401 session', async () => {
    await signIn();
    const res = await call({ currentPassword: OLD, newPassword: NEW });
    expect(res.status).toBe(401);
    expect((await res.json()).code).toBe('session');
  });

  test('GET → 405 e text/plain → 415', async () => {
    const { cookie: a } = await signIn();
    expect((await call({}, a, { method: 'GET' })).status).toBe(405);
    expect((await call('x', a, { type: 'text/plain' })).status).toBe(415);
  });

  test('config: rota e rate limit', () => {
    expect(config.path).toBe('/api/password');
    expect(config.rateLimit).toEqual({ windowLimit: 5, windowSize: 180, aggregateBy: ['ip', 'domain'] });
  });
});

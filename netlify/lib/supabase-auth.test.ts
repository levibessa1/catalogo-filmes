import { afterEach, beforeEach, vi } from 'vitest';
import { getAuthProvider, setAuthProviderForTests, setSupabaseTimeoutForTests, supabaseFor } from './auth-provider';
import { getFavoritesStore } from './favorites-store';

/**
 * Testes do adaptador real (supabaseAuth) com um fetch falso no lugar da rede:
 * o wrapper de timeout delega a globalThis.fetch, então basta trocá-lo.
 */
type Route = (url: URL, init: RequestInit) => Response | Promise<Response>;
let route: Route;
let calls: { method: string; url: URL; init: RequestInit }[];

const API = { 'x-supabase-api-version': '2024-01-01', 'Content-Type': 'application/json' };
const ok = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: API });
const fail = (status: number, code: string, extra: Record<string, unknown> = {}) =>
  new Response(JSON.stringify({ code, error_code: code, msg: code, ...extra }), { status, headers: API });
const USER = { id: 'u-1', email: 'ana@exemplo.com', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const session = (n = 1) => ({ access_token: `at-${n}`, refresh_token: `rt-${n}`, expires_in: 3600, token_type: 'bearer', user: USER });
const is = (url: URL, method: string, path: string, init: RequestInit, grant?: string) =>
  (init.method ?? 'GET') === method && url.pathname === `/auth/v1${path}` && (!grant || url.searchParams.get('grant_type') === grant);

beforeEach(() => {
  process.env.SUPABASE_URL = 'https://proj.supabase.test';
  process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_teste';
  setAuthProviderForTests(null);
  calls = [];
  route = () => { throw new Error('rota não esperada'); };
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    calls.push({ method: init.method ?? 'GET', url, init });
    return route(url, init);
  }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  setSupabaseTimeoutForTests(null);
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_PUBLISHABLE_KEY;
});

const auth = () => getAuthProvider();

describe('timeout das chamadas ao Supabase', () => {
  test('toda chamada leva um AbortSignal e mantém o Authorization do token', async () => {
    route = () => ok([]);
    await supabaseFor('at-abc').from('favoritos').select('*');
    const { init } = calls[0];
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer at-abc');
  });

  test('Supabase lento: a chamada é abortada e vira exceção (502 nas funções)', async () => {
    setSupabaseTimeoutForTests(20);
    const hang: Route = (_u, init) => new Promise((_r, reject) => {
      init.signal?.addEventListener('abort', () => reject(init.signal!.reason));
    });
    route = hang;
    await expect(auth().signIn('ana@exemplo.com', 'x')).rejects.toBeTruthy();
    await expect(auth().verify('at-1')).rejects.toBeTruthy();
    await expect(auth().refresh('rt-1')).rejects.toBeTruthy();
    await expect(auth().changePassword('ana@exemplo.com', 'a', 'b')).rejects.toBeTruthy();
  });

  test('Supabase lento nos favoritos: o store rejeita (favorites.mts responde 502)', async () => {
    setSupabaseTimeoutForTests(20);
    route = (_u, init) => new Promise((_r, reject) => {
      init.signal?.addEventListener('abort', () => reject(init.signal!.reason));
    });
    const store = getFavoritesStore({ user: { id: 'u-1', email: 'ana@exemplo.com' }, accessToken: 'at-1' });
    await expect(store.list('casal')).rejects.toBeTruthy();
  });
});

describe('signIn', () => {
  test('sucesso devolve os tokens', async () => {
    route = (u, i) => (is(u, 'POST', '/token', i, 'password') ? ok(session()) : fail(404, 'x'));
    expect(await auth().signIn('ana@exemplo.com', 'certa')).toEqual({ accessToken: 'at-1', refreshToken: 'rt-1' });
  });
  test('invalid_credentials → null', async () => {
    route = () => fail(400, 'invalid_credentials');
    expect(await auth().signIn('ana@exemplo.com', 'errada')).toBeNull();
  });
  test('500 → lança', async () => {
    route = () => fail(500, 'unexpected_failure');
    await expect(auth().signIn('ana@exemplo.com', 'x')).rejects.toBeTruthy();
  });
});

describe('verify (getUser, conferido no servidor)', () => {
  test('sucesso: consulta /user com o token e devolve id e e-mail', async () => {
    route = (u, i) => (is(u, 'GET', '/user', i) ? ok(USER) : fail(404, 'x'));
    expect(await auth().verify('at-1')).toEqual({ id: 'u-1', email: 'ana@exemplo.com' });
    expect(new Headers(calls[0].init.headers).get('Authorization')).toBe('Bearer at-1');
  });
  test.each([
    [401, 'bad_jwt'],
    [403, 'bad_jwt'],
    [403, 'session_not_found'],
    [404, 'user_not_found'],
  ])('%i %s → null (sessão revogada ou inválida)', async (status, code) => {
    route = () => fail(status, code);
    expect(await auth().verify('at-1')).toBeNull();
  });
  test('500 → lança', async () => {
    route = () => fail(500, 'unexpected_failure');
    await expect(auth().verify('at-1')).rejects.toBeTruthy();
  });
  test('rede fora → lança', async () => {
    route = () => { throw new TypeError('fetch failed'); };
    await expect(auth().verify('at-1')).rejects.toBeTruthy();
  });
});

describe('refresh', () => {
  test('sucesso devolve tokens novos', async () => {
    route = (u, i) => (is(u, 'POST', '/token', i, 'refresh_token') ? ok(session(2)) : fail(404, 'x'));
    expect(await auth().refresh('rt-1')).toEqual({ accessToken: 'at-2', refreshToken: 'rt-2' });
  });
  test.each(['refresh_token_not_found', 'refresh_token_already_used', 'session_not_found', 'session_expired'])(
    '%s → null', async (code) => {
      route = () => fail(400, code);
      expect(await auth().refresh('rt-1')).toBeNull();
    },
  );
  test('5xx → lança dentro do prazo (o auth-js repetiria por até 30 s)', async () => {
    setSupabaseTimeoutForTests(100);
    route = () => fail(503, 'x');
    await expect(auth().refresh('rt-1')).rejects.toBeTruthy();
  });
});

describe('changePassword', () => {
  const withUpdate = (update: Route): Route => (u, i) => {
    if (is(u, 'POST', '/token', i, 'password')) return ok(session(7));
    if (is(u, 'PUT', '/user', i)) return update(u, i);
    if (is(u, 'POST', '/logout', i)) return new Response(null, { status: 204 });
    return fail(404, 'x');
  };
  const loggedOut = () => calls.filter((c) => c.method === 'POST' && c.url.pathname === '/auth/v1/logout');

  test('sucesso devolve os tokens da sessão nova e não a encerra', async () => {
    route = withUpdate(() => ok(USER));
    expect(await auth().changePassword('ana@exemplo.com', 'atual', 'nova-123')).toEqual({
      status: 'ok', tokens: { accessToken: 'at-7', refreshToken: 'rt-7' },
    });
    expect(loggedOut()).toHaveLength(0);
  });
  test('senha atual errada → wrong-current', async () => {
    route = () => fail(400, 'invalid_credentials');
    expect(await auth().changePassword('ana@exemplo.com', 'errada', 'nova-123')).toEqual({ status: 'wrong-current' });
  });
  test('weak sem pwned → weak, e encerra a sessão aberta para a troca', async () => {
    route = withUpdate(() => fail(422, 'weak_password', { weak_password: { reasons: ['characters'] } }));
    expect(await auth().changePassword('ana@exemplo.com', 'atual', 'fraca')).toEqual({ status: 'weak', pwned: false });
    expect(loggedOut()).toHaveLength(1);
    expect(loggedOut()[0].url.searchParams.get('scope')).toBe('local');
  });
  test('weak com pwned → weak pwned', async () => {
    route = withUpdate(() => fail(422, 'weak_password', { weak_password: { reasons: ['pwned'] } }));
    expect(await auth().changePassword('ana@exemplo.com', 'atual', 'password123')).toEqual({ status: 'weak', pwned: true });
    expect(loggedOut()).toHaveLength(1);
  });
  test('same_password → same, e encerra a sessão aberta', async () => {
    route = withUpdate(() => fail(422, 'same_password'));
    expect(await auth().changePassword('ana@exemplo.com', 'atual', 'atual2')).toEqual({ status: 'same' });
    expect(loggedOut()).toHaveLength(1);
  });
  test('updateUser 500 → lança, e encerra a sessão aberta (mesmo se o logout falhar)', async () => {
    route = (u, i) => {
      if (is(u, 'POST', '/token', i, 'password')) return ok(session(7));
      if (is(u, 'POST', '/logout', i)) return fail(500, 'x');
      return fail(500, 'unexpected_failure');
    };
    await expect(auth().changePassword('ana@exemplo.com', 'atual', 'nova-123')).rejects.toBeTruthy();
    expect(loggedOut()).toHaveLength(1);
  });
});

describe('signOut', () => {
  test('sucesso chama /logout com o escopo pedido', async () => {
    route = () => new Response(null, { status: 204 });
    await auth().signOut('at-1', 'others');
    expect(calls[0].url.pathname).toBe('/auth/v1/logout');
    expect(calls[0].url.searchParams.get('scope')).toBe('others');
  });
  test.each([[401, 'bad_jwt'], [403, 'session_not_found'], [404, 'user_not_found']])(
    'token morto (%i %s) → idempotente, não lança', async (status, code) => {
      route = () => fail(status, code);
      await expect(auth().signOut('at-1', 'local')).resolves.toBeUndefined();
    },
  );
  test('500 → lança', async () => {
    route = () => fail(500, 'x');
    await expect(auth().signOut('at-1', 'local')).rejects.toBeTruthy();
  });
});

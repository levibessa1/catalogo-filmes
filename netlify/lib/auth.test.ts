import { afterEach, beforeEach } from 'vitest';
import { checkPassword, createSessionToken, protect, SESSION_SECONDS, verifySessionToken } from './auth';

const PASSWORD = 'senha-de-teste';
const SECRET = 's'.repeat(32);
const NOW = Date.UTC(2026, 0, 1);

beforeEach(() => {
  process.env.SITE_PASSWORD = PASSWORD;
  process.env.SESSION_SECRET = SECRET;
});
afterEach(() => {
  delete process.env.SITE_PASSWORD;
  delete process.env.SESSION_SECRET;
});

describe('checkPassword', () => {
  test('senha certa', () => expect(checkPassword(PASSWORD)).toBe(true));
  test.each(['', 'errada', `${PASSWORD} `, PASSWORD.toUpperCase()])('recusa "%s"', (p) => {
    expect(checkPassword(p)).toBe(false);
  });
  test('sem SITE_PASSWORD recusa até a senha vazia', () => {
    delete process.env.SITE_PASSWORD;
    expect(checkPassword('')).toBe(false);
  });
});

describe('token de sessão', () => {
  test('vale até expirar', () => {
    const token = createSessionToken(NOW);
    expect(verifySessionToken(token, NOW)).toBe(true);
    expect(verifySessionToken(token, NOW + SESSION_SECONDS * 1000 - 1000)).toBe(true);
    expect(verifySessionToken(token, NOW + SESSION_SECONDS * 1000)).toBe(false);
  });

  test('não carrega a senha nem o segredo', () => {
    const token = createSessionToken(NOW);
    expect(token).not.toContain(PASSWORD);
    expect(token).not.toContain(SECRET);
  });

  test('validade adulterada é recusada', () => {
    const [exp, mac] = createSessionToken(NOW).split('.');
    expect(verifySessionToken(`${Number(exp) + 9999}.${mac}`, NOW)).toBe(false);
  });

  test.each(['', 'abc', '.', '123.', 'x.y.z'])('lixo "%s" é recusado', (t) => {
    expect(verifySessionToken(t, NOW)).toBe(false);
  });

  test('trocar a senha derruba as sessões antigas', () => {
    const token = createSessionToken(NOW);
    process.env.SITE_PASSWORD = 'outra-senha';
    expect(verifySessionToken(token, NOW)).toBe(false);
  });

  test('trocar o segredo derruba as sessões antigas', () => {
    const token = createSessionToken(NOW);
    process.env.SESSION_SECRET = 'z'.repeat(32);
    expect(verifySessionToken(token, NOW)).toBe(false);
  });

  test('segredo curto não vale', () => {
    process.env.SESSION_SECRET = 'curto';
    expect(() => createSessionToken(NOW)).toThrow();
  });
});

describe('protect', () => {
  const handler = protect(async () => Response.json({ segredo: true }));
  const call = (cookie?: string) =>
    handler(new Request('https://site.test/api/x', { headers: cookie ? { cookie } : {} }), {} as never);

  test('sem cookie → 401 com code "session" e sem rodar o conteúdo', async () => {
    const res = await call();
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Entre com a senha para continuar', code: 'session' });
  });

  test('cookie inválido → 401', async () => {
    expect((await call('__Host-sessao=falso')).status).toBe(401);
  });

  test('cookie válido, no meio de outros → passa, sem cache compartilhado', async () => {
    const res = await call(`a=1; __Host-sessao=${createSessionToken(Date.now())}; b=2`);
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
  });

  test.each(['SITE_PASSWORD', 'SESSION_SECRET'])('sem %s no servidor → 503 (fecha, não abre)', async (name) => {
    const token = createSessionToken(Date.now());
    delete process.env[name];
    expect((await call(`__Host-sessao=${token}`)).status).toBe(503);
  });
});

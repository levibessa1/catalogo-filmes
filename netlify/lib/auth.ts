import { createHmac } from 'node:crypto';
import type { Context } from '@netlify/functions';
import { sameSecret } from './secrets';

/** Duração da sessão: 7 dias. */
export const SESSION_SECONDS = 7 * 24 * 60 * 60;
const MIN_SECRET_LENGTH = 32;
const NO_STORE = 'private, no-store';

export function authConfigured(): boolean {
  return Boolean(process.env.SITE_PASSWORD) && (process.env.SESSION_SECRET?.length ?? 0) >= MIN_SECRET_LENGTH;
}

export function checkPassword(received: string): boolean {
  const expected = process.env.SITE_PASSWORD;
  return Boolean(expected) && sameSecret(expected!, received);
}

/** A senha entra na chave: trocar SITE_PASSWORD ou SESSION_SECRET encerra todas as sessões. */
function sign(expiresAt: string): string {
  if (!authConfigured()) throw new Error('Login não configurado');
  const key = createHmac('sha256', process.env.SESSION_SECRET!).update(process.env.SITE_PASSWORD!).digest();
  return createHmac('sha256', key).update(expiresAt).digest('base64url');
}

/** `<expira em segundos>.<assinatura>` — sem estado no servidor. */
export function createSessionToken(now: number): string {
  const expiresAt = String(Math.floor(now / 1000) + SESSION_SECONDS);
  return `${expiresAt}.${sign(expiresAt)}`;
}

export function verifySessionToken(token: string, now: number): boolean {
  const match = /^(\d+)\.([\w-]+)$/.exec(token);
  if (!match || !authConfigured()) return false;
  const [, expiresAt, mac] = match;
  return sameSecret(sign(expiresAt), mac) && Number(expiresAt) * 1000 > now;
}

/** No `netlify dev` o site é http (inclusive no celular pela rede local), onde cookie Secure não grava. */
const isLocalDev = () => process.env.NETLIFY_DEV === 'true';
const cookieName = () => (isLocalDev() ? 'sessao' : '__Host-sessao');

export function sessionCookie(token: string, maxAge: number = SESSION_SECONDS): string {
  const secure = isLocalDev() ? '' : ' Secure;';
  return `${cookieName()}=${token}; Path=/; HttpOnly;${secure} SameSite=Strict; Max-Age=${maxAge}`;
}

function readCookie(req: Request): string {
  const prefix = `${cookieName()}=`;
  const pair = (req.headers.get('cookie') ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith(prefix));
  return pair?.slice(prefix.length) ?? '';
}

export const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { 'Cache-Control': NO_STORE, ...headers } });

export const notConfigured = () => reply({ error: 'Login não configurado no servidor' }, 503);

/** Devolve a resposta de recusa, ou null se a sessão vale. */
export function denyWithoutSession(req: Request): Response | null {
  if (!authConfigured()) return notConfigured();
  if (verifySessionToken(readCookie(req), Date.now())) return null;
  return reply({ error: 'Entre com a senha para continuar', code: 'session' }, 401);
}

type Handler = (req: Request, context: Context) => Promise<Response>;

/** Só roda o handler com sessão válida, e impede cache compartilhado da resposta. */
export function protect(handler: Handler): Handler {
  return async (req, context) => {
    const denied = denyWithoutSession(req);
    if (denied) return denied;
    const res = await handler(req, context);
    res.headers.set('Cache-Control', NO_STORE);
    return res;
  };
}

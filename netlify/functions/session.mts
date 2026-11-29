import type { Config } from '@netlify/functions';
import { notConfigured, readTokens, reply, resolveSession, sessionCookies, withCookies } from '../lib/auth';
import { authConfigured, getAuthProvider } from '../lib/auth-provider';

/** GET: há sessão válida (e de quem)? DELETE: sair (encerra a sessão deste aparelho e apaga os cookies). */
export default async (req: Request): Promise<Response> => {
  if (req.method === 'DELETE') {
    const { accessToken } = readTokens(req);
    if (accessToken && authConfigured()) {
      // Se o Supabase falhar, o aparelho sai do mesmo jeito: os cookies são apagados.
      await getAuthProvider().signOut(accessToken, 'local').catch(() => undefined);
    }
    return withCookies(reply({ ok: true }), sessionCookies(null));
  }
  if (req.method !== 'GET') return reply({ error: 'Método não permitido' }, 405);
  if (!authConfigured()) return notConfigured();

  let found;
  try {
    found = await resolveSession(req);
  } catch {
    return reply({ error: 'Não deu para falar com o servidor de login' }, 502);
  }
  if (!found) {
    const { accessToken, refreshToken } = readTokens(req);
    const res = reply({ error: 'Entre com e-mail e senha para continuar', code: 'session' }, 401);
    return accessToken || refreshToken ? withCookies(res, sessionCookies(null)) : res;
  }
  return withCookies(reply({ ok: true, email: found.session.user.email }), found.setCookies);
};

export const config: Config = { path: '/api/session' };

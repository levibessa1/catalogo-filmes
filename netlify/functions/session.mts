import type { Config } from '@netlify/functions';
import { authenticate, readTokens, reply, sessionCookies, withCookies } from '../lib/auth';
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
  const out = await authenticate(req);
  if ('deny' in out) return out.deny;
  return withCookies(reply({ ok: true, email: out.session.user.email }), out.setCookies);
};

export const config: Config = { path: '/api/session' };

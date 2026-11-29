import type { Config } from '@netlify/functions';
import { protect, reply, sessionCookies, withCookies } from '../lib/auth';
import { getAuthProvider } from '../lib/auth-provider';

const MIN_NEW = 8;
const MAX_NEW = 72; // limite do bcrypt
const MAX_CURRENT = 200;

export default protect(async (req, _context, session) => {
  if (req.method !== 'POST') return reply({ error: 'Método não permitido' }, 405);
  if (!req.headers.get('Content-Type')?.startsWith('application/json')) return reply({ error: 'Envie JSON' }, 415);

  const body = (await req.json().catch(() => null)) as { currentPassword?: unknown; newPassword?: unknown } | null;
  const current = body?.currentPassword;
  const next = body?.newPassword;
  if (typeof current !== 'string' || !current || current.length > MAX_CURRENT || typeof next !== 'string' || !next) {
    return reply({ error: 'Informe a senha atual e a nova' }, 400);
  }
  if (next.length < MIN_NEW || next.length > MAX_NEW) {
    return reply({ error: `A nova senha precisa ter de ${MIN_NEW} a ${MAX_NEW} caracteres` }, 400);
  }
  if (next === current) return reply({ error: 'A nova senha precisa ser diferente da atual' }, 400);

  const auth = getAuthProvider();
  let result;
  try {
    result = await auth.changePassword(session.user.email, current, next);
  } catch {
    return reply({ error: 'Não deu para trocar a senha agora' }, 502);
  }
  if (result.status === 'wrong-current') {
    return reply({ error: 'Senha atual incorreta', code: 'current-password' }, 401);
  }
  if (result.status !== 'ok') {
    const error = result.status === 'weak' ? 'Senha fraca: use letras e números' : 'A nova senha precisa ser diferente da atual';
    return reply({ error }, 400);
  }

  // A senha já mudou: se encerrar as outras sessões falhar, ainda assim a troca vale.
  try {
    await auth.signOut(result.tokens.accessToken, 'others');
  } catch {
    // sem log: nada de token ou senha em console
  }
  return withCookies(reply({ ok: true }), sessionCookies(result.tokens));
});

export const config: Config = {
  path: '/api/password',
  rateLimit: { windowLimit: 5, windowSize: 180, aggregateBy: ['ip', 'domain'] },
};

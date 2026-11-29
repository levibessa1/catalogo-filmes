import type { Config } from '@netlify/functions';
import { denyWithoutSession, reply, sessionCookie } from '../lib/auth';

/** GET: há sessão válida? DELETE: sair (apaga o cookie deste aparelho). */
export default async (req: Request): Promise<Response> => {
  if (req.method === 'DELETE') return reply({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0) });
  if (req.method !== 'GET') return reply({ error: 'Método não permitido' }, 405);
  return denyWithoutSession(req) ?? reply({ ok: true });
};

export const config: Config = { path: '/api/session' };

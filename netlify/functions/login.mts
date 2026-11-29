import type { Config } from '@netlify/functions';
import { authConfigured, checkPassword, createSessionToken, notConfigured, reply, sessionCookie } from '../lib/auth';

const MAX_PASSWORD_LENGTH = 200;

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') return reply({ error: 'Método não permitido' }, 405);
  // Formulário comum de outro site não consegue enviar JSON sem preflight.
  if (!req.headers.get('Content-Type')?.startsWith('application/json')) {
    return reply({ error: 'Envie JSON' }, 415);
  }
  if (!authConfigured()) return notConfigured();

  const body = (await req.json().catch(() => null)) as { password?: unknown } | null;
  const password = body?.password;
  if (typeof password !== 'string' || !password || password.length > MAX_PASSWORD_LENGTH) {
    return reply({ error: 'Informe a senha' }, 400);
  }
  if (!checkPassword(password)) return reply({ error: 'Senha incorreta' }, 401);

  return reply({ ok: true }, 200, { 'Set-Cookie': sessionCookie(createSessionToken(Date.now())) });
};

export const config: Config = {
  path: '/api/login',
  // Contra adivinhação: 5 tentativas a cada 3 minutos por IP.
  rateLimit: { windowLimit: 5, windowSize: 180, aggregateBy: ['ip', 'domain'] },
};

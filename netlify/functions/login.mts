import type { Config } from '@netlify/functions';
import { notConfigured, reply, sessionCookies, withCookies } from '../lib/auth';
import { authConfigured, getAuthProvider } from '../lib/auth-provider';

const MAX_EMAIL_LENGTH = 254;
const MAX_PASSWORD_LENGTH = 200;

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') return reply({ error: 'Método não permitido' }, 405);
  // Formulário comum de outro site não consegue enviar JSON sem preflight.
  if (!req.headers.get('Content-Type')?.startsWith('application/json')) {
    return reply({ error: 'Envie JSON' }, 415);
  }
  if (!authConfigured()) return notConfigured();

  const body = (await req.json().catch(() => null)) as { email?: unknown; password?: unknown } | null;
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = body?.password;
  if (!email.includes('@') || email.length > MAX_EMAIL_LENGTH) return reply({ error: 'Informe e-mail e senha' }, 400);
  if (typeof password !== 'string' || !password || password.length > MAX_PASSWORD_LENGTH) {
    return reply({ error: 'Informe e-mail e senha' }, 400);
  }

  let tokens;
  try {
    tokens = await getAuthProvider().signIn(email, password);
  } catch {
    return reply({ error: 'Não deu para entrar agora' }, 502);
  }
  // Mesma resposta para senha errada e e-mail inexistente: não revela quem tem conta.
  if (!tokens) return reply({ error: 'E-mail ou senha incorretos', code: 'credentials' }, 401);

  return withCookies(reply({ ok: true }), sessionCookies(tokens));
};

export const config: Config = {
  path: '/api/login',
  // Contra adivinhação: 5 tentativas a cada 3 minutos por IP.
  rateLimit: { windowLimit: 5, windowSize: 180, aggregateBy: ['ip', 'domain'] },
};

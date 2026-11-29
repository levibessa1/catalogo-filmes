import { createSessionToken } from '../lib/auth';

/** Liga o login no ambiente de teste e devolve o cabeçalho Cookie de uma sessão válida. */
export function signIn(): { cookie: string } {
  process.env.SITE_PASSWORD = 'senha-de-teste';
  process.env.SESSION_SECRET = 's'.repeat(32);
  return { cookie: `__Host-sessao=${createSessionToken(Date.now())}` };
}

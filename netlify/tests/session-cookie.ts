import { getAuthProvider, memoryAuth, setAuthProviderForTests, type AuthProvider } from '../lib/auth-provider';

const PASSWORD = 'senha-de-teste';
const USERS = { 'teste@casa.br': PASSWORD, 'outra@casa.br': PASSWORD };
let installed: AuthProvider | null = null;

/**
 * Liga o login (provedor em memória) no ambiente de teste e devolve o cabeçalho Cookie
 * de uma sessão válida do e-mail pedido. Reaproveita o provedor enquanto ele for o ativo.
 */
export async function signIn(email = 'teste@casa.br'): Promise<{ cookie: string }> {
  process.env.SUPABASE_URL = 'https://supabase.test';
  process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_teste';
  if (!installed || getAuthProvider() !== installed) {
    installed = memoryAuth(USERS);
    setAuthProviderForTests(installed);
  }
  const tokens = await installed.signIn(email, PASSWORD);
  if (!tokens) throw new Error(`signIn de teste falhou para ${email}`);
  return { cookie: `__Host-sessao=${tokens.accessToken}; __Host-renova=${tokens.refreshToken}` };
}

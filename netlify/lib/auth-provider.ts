import { createClient, isAuthRetryableFetchError, type SupabaseClient } from '@supabase/supabase-js';

export interface Tokens { accessToken: string; refreshToken: string }
export interface AuthUser { id: string; email: string }
export interface Session { user: AuthUser; accessToken: string }
export type ChangeResult =
  | { status: 'ok'; tokens: Tokens }
  | { status: 'wrong-current' | 'weak' | 'same' };

export interface AuthProvider {
  /** null = credenciais inválidas; lança em falha de rede/5xx. */
  signIn(email: string, password: string): Promise<Tokens | null>;
  /** null = inválido ou expirado. */
  verify(accessToken: string): Promise<AuthUser | null>;
  /** null = revogado ou inválido. */
  refresh(refreshToken: string): Promise<Tokens | null>;
  changePassword(email: string, current: string, next: string): Promise<ChangeResult>;
  signOut(accessToken: string, scope: 'local' | 'others'): Promise<void>;
}

const MIN_PASSWORD = 8;

export function authConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY);
}

/** Client sem sessão persistida; com token, envia Authorization: Bearer. Só a chave publicável, nunca a secreta. */
export function supabaseFor(accessToken?: string): SupabaseClient {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error('SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY não configurados');
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : {},
  });
}

type ErrLike = { code?: string; message?: string } | null;
const codeOf = (e: ErrLike): string | undefined => (e as { code?: string } | null)?.code;

/** Erros que significam "token/sessão não vale mais" (e não falha de infraestrutura). */
const DEAD_TOKEN_CODES = new Set([
  'bad_jwt', 'session_not_found', 'session_expired', 'refresh_token_not_found',
  'refresh_token_already_used', 'user_not_found', 'no_authorization',
]);

function supabaseAuth(): AuthProvider {
  return {
    async signIn(email, password) {
      const { data, error } = await supabaseFor().auth.signInWithPassword({ email, password });
      if (error) {
        if (codeOf(error) === 'invalid_credentials') return null;
        throw error;
      }
      if (!data.session) throw new Error('Supabase não devolveu sessão');
      return { accessToken: data.session.access_token, refreshToken: data.session.refresh_token };
    },

    async verify(accessToken) {
      const { data, error } = await supabaseFor().auth.getClaims(accessToken);
      if (error) {
        // Só "inválido" vira null; falha de infraestrutura (rede/5xx) lança.
        if (isAuthRetryableFetchError(error) || ((error as { status?: number }).status ?? 0) >= 500) throw error;
        return null;
      }
      const claims = data?.claims;
      if (!claims?.sub || !claims.email) return null;
      return { id: claims.sub, email: claims.email };
    },

    async refresh(refreshToken) {
      const { data, error } = await supabaseFor().auth.refreshSession({ refresh_token: refreshToken });
      if (error) {
        const code = codeOf(error);
        if (code && DEAD_TOKEN_CODES.has(code)) return null;
        throw error;
      }
      if (!data.session) return null;
      return { accessToken: data.session.access_token, refreshToken: data.session.refresh_token };
    },

    async changePassword(email, current, next) {
      const client = supabaseFor();
      const login = await client.auth.signInWithPassword({ email, password: current });
      if (login.error) {
        if (codeOf(login.error) === 'invalid_credentials') return { status: 'wrong-current' };
        throw login.error;
      }
      const { error } = await client.auth.updateUser({ password: next });
      if (error) {
        const code = codeOf(error);
        if (code === 'weak_password') return { status: 'weak' };
        if (code === 'same_password') return { status: 'same' };
        throw error;
      }
      // updateUser não devolve tokens; a sessão do client (após o login acima) segue válida.
      const { data: s, error: sErr } = await client.auth.getSession();
      if (sErr || !s.session) throw sErr ?? new Error('Supabase não devolveu sessão');
      return { status: 'ok', tokens: { accessToken: s.session.access_token, refreshToken: s.session.refresh_token } };
    },

    async signOut(accessToken, scope) {
      const { error } = await supabaseFor().auth.admin.signOut(accessToken, scope);
      if (error) {
        const code = codeOf(error);
        if (code && DEAD_TOKEN_CODES.has(code)) return; // já estava encerrada: logout é idempotente
        throw error;
      }
    },
  };
}

interface MemSession {
  sid: number;
  email: string;
  tokens: Tokens;
  /** Tokens devolvidos no primeiro refresh com este refresh token (janela de reuso do Supabase). */
  next?: MemSession;
}

/** Provedor em memória, para testes. Ids estáveis: 'u-' + e-mail. */
export function memoryAuth(users: Record<string, string>): AuthProvider {
  const passwords = new Map(Object.entries(users));
  const byAccess = new Map<string, MemSession>();
  const byRefresh = new Map<string, MemSession>();
  const revoked = new Set<number>();
  let seq = 0;

  const create = (email: string, sid = ++seq): MemSession => {
    const s: MemSession = {
      sid,
      email,
      tokens: { accessToken: `at-${crypto.randomUUID()}`, refreshToken: `rt-${crypto.randomUUID()}` },
    };
    byAccess.set(s.tokens.accessToken, s);
    byRefresh.set(s.tokens.refreshToken, s);
    return s;
  };
  /** Access só vale enquanto não foi rotacionado nem a sessão revogada. */
  const live = (at: string): MemSession | null => {
    const s = byAccess.get(at);
    return s && !s.next && !revoked.has(s.sid) ? s : null;
  };

  return {
    async signIn(email, password) {
      if (!passwords.has(email) || passwords.get(email) !== password) return null;
      return create(email).tokens;
    },
    async verify(accessToken) {
      const s = live(accessToken);
      return s ? { id: `u-${s.email}`, email: s.email } : null;
    },
    async refresh(refreshToken) {
      const s = byRefresh.get(refreshToken);
      if (!s || revoked.has(s.sid)) return null;
      s.next ??= create(s.email, s.sid);
      return s.next.tokens;
    },
    async changePassword(email, current, next) {
      if (passwords.get(email) !== current) return { status: 'wrong-current' };
      if (next === current) return { status: 'same' };
      if (next.length < MIN_PASSWORD) return { status: 'weak' };
      passwords.set(email, next);
      return { status: 'ok', tokens: create(email).tokens };
    },
    async signOut(accessToken, scope) {
      const cur = byAccess.get(accessToken);
      if (!cur) return;
      if (scope === 'local') {
        revoked.add(cur.sid);
        return;
      }
      for (const s of byAccess.values()) {
        if (s.email === cur.email && s.sid !== cur.sid) revoked.add(s.sid);
      }
    },
  };
}

let injected: AuthProvider | null = null;

/** Cria o adaptador Supabase a cada chamada, nunca ao importar o módulo. */
export function getAuthProvider(): AuthProvider {
  return injected ?? supabaseAuth();
}

export function setAuthProviderForTests(p: AuthProvider | null): void {
  injected = p;
}

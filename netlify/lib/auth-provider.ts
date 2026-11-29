import {
  createClient, isAuthRetryableFetchError, isAuthSessionMissingError, isAuthWeakPasswordError, type SupabaseClient,
} from '@supabase/supabase-js';

export interface Tokens { accessToken: string; refreshToken: string }
export interface AuthUser { id: string; email: string }
export interface Session { user: AuthUser; accessToken: string }
export type ChangeResult =
  | { status: 'ok'; tokens: Tokens }
  | { status: 'weak'; pwned?: boolean }
  | { status: 'wrong-current' }
  | { status: 'same' };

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

const DEFAULT_TIMEOUT_MS = 5000;
let timeoutMs = DEFAULT_TIMEOUT_MS;

/** Só para testes: encurta o timeout das chamadas ao Supabase (null volta ao padrão). */
export function setSupabaseTimeoutForTests(ms: number | null): void {
  timeoutMs = ms ?? DEFAULT_TIMEOUT_MS;
}

/**
 * Supabase lento não pode segurar a função: cada chamada tem prazo e, estourado, vira exceção (502 nas funções).
 * O aborto sai como AbortError, que o PostgREST não repete; `deadline` corta de vez as chamadas de um client.
 */
function timedFetch(deadline?: AbortSignal): typeof fetch {
  return async (input, init) => {
    const signals = [AbortSignal.timeout(timeoutMs), ...(init?.signal ? [init.signal] : []), ...(deadline ? [deadline] : [])];
    const signal = AbortSignal.any(signals);
    const timedOut = () => new DOMException('Supabase não respondeu a tempo', 'AbortError');
    if (signal.aborted) throw timedOut();
    try {
      return await globalThis.fetch(input, { ...init, signal });
    } catch (e) {
      throw signal.aborted ? timedOut() : e;
    }
  };
}

/**
 * Client sem sessão persistida; com token, envia Authorization: Bearer. Só a chave publicável, nunca a secreta.
 * Sem novas tentativas no banco: melhor um 502 rápido que segurar a função.
 */
export function supabaseFor(accessToken?: string, deadline?: AbortSignal): SupabaseClient {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error('SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY não configurados');
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    db: { retry: false },
    global: {
      fetch: timedFetch(deadline),
      ...(accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : {}),
    },
  });
}

/** Roda `fn` com prazo total: o refresh do auth-js repete falhas de rede por até 30 s. */
async function withDeadline<T>(fn: (deadline: AbortSignal) => Promise<T>): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const expired = new Promise<never>((_r, reject) => {
    ctrl.signal.addEventListener('abort', () => reject(new DOMException('Supabase não respondeu a tempo', 'AbortError')));
  });
  try {
    return await Promise.race([fn(ctrl.signal), expired]);
  } finally {
    clearTimeout(timer);
    ctrl.abort(); // corta as novas tentativas que ainda estiverem pendentes
  }
}

type ErrLike = { code?: string; message?: string } | null;
const codeOf = (e: ErrLike): string | undefined => (e as { code?: string } | null)?.code;
const statusOf = (e: unknown): number => (e as { status?: number } | null)?.status ?? 0;

/** Erros que significam "token/sessão não vale mais" (e não falha de infraestrutura). */
const DEAD_TOKEN_CODES = new Set([
  'bad_jwt', 'session_not_found', 'session_expired', 'refresh_token_not_found',
  'refresh_token_already_used', 'user_not_found', 'no_authorization',
]);
/** O auth-js transforma session_not_found em AuthSessionMissingError, sem code. */
const isDeadToken = (e: ErrLike): boolean =>
  isAuthSessionMissingError(e) || DEAD_TOKEN_CODES.has(codeOf(e) ?? '');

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
      // getUser consulta o servidor: enxerga sessões revogadas (ex.: após "Trocar senha" em outro aparelho).
      const { data, error } = await supabaseFor().auth.getUser(accessToken);
      if (error) {
        // Só "inválido/expirado/revogado" vira null; falha de infraestrutura (rede/timeout/5xx) lança.
        if (isAuthRetryableFetchError(error) || statusOf(error) >= 500) throw error;
        return null;
      }
      const user = data?.user;
      if (!user?.id || !user.email) return null;
      return { id: user.id, email: user.email };
    },

    async refresh(refreshToken) {
      const { data, error } = await withDeadline((d) => supabaseFor(undefined, d).auth.refreshSession({ refresh_token: refreshToken }));
      if (error) {
        if (isDeadToken(error)) return null;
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
      let done = false;
      try {
        const { error } = await client.auth.updateUser({ password: next });
        if (error) {
          if (isAuthWeakPasswordError(error)) return { status: 'weak', pwned: error.reasons.includes('pwned') };
          if (codeOf(error) === 'weak_password') return { status: 'weak', pwned: false };
          if (codeOf(error) === 'same_password') return { status: 'same' };
          throw error;
        }
        // updateUser não devolve tokens; a sessão do client (após o login acima) segue válida.
        const { data: s, error: sErr } = await client.auth.getSession();
        if (sErr || !s.session) throw sErr ?? new Error('Supabase não devolveu sessão');
        done = true;
        return { status: 'ok', tokens: { accessToken: s.session.access_token, refreshToken: s.session.refresh_token } };
      } finally {
        // Troca não aconteceu: encerra a sessão aberta só para ela, sem deixar sessão órfã.
        if (!done) await client.auth.signOut({ scope: 'local' }).catch(() => undefined);
      }
    },

    async signOut(accessToken, scope) {
      const { error } = await supabaseFor().auth.admin.signOut(accessToken, scope);
      if (error) {
        if (isDeadToken(error)) return; // já estava encerrada: logout é idempotente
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

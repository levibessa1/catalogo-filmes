import type { Context } from '@netlify/functions';
import { authConfigured, getAuthProvider, type Session, type Tokens } from './auth-provider';

/** Duração dos cookies: 7 dias. */
export const SESSION_SECONDS = 7 * 24 * 60 * 60;
const NO_STORE = 'private, no-store';

/** No `netlify dev` o site é http (inclusive no celular pela rede local), onde cookie Secure não grava. */
const isLocalDev = () => process.env.NETLIFY_DEV === 'true';
const prefix = () => (isLocalDev() ? '' : '__Host-');
const accessName = () => `${prefix()}sessao`;
const refreshName = () => `${prefix()}renova`;

function cookie(name: string, value: string, maxAge: number): string {
  const secure = isLocalDev() ? '' : ' Secure;';
  return `${name}=${value}; Path=/; HttpOnly;${secure} SameSite=Strict; Max-Age=${maxAge}`;
}

/** Os dois cookies da sessão; `null` apaga ambos. */
export function sessionCookies(tokens: Tokens | null): string[] {
  const maxAge = tokens ? SESSION_SECONDS : 0;
  return [
    cookie(accessName(), tokens?.accessToken ?? '', maxAge),
    cookie(refreshName(), tokens?.refreshToken ?? '', maxAge),
  ];
}

export function readTokens(req: Request): { accessToken: string; refreshToken: string } {
  const pairs = (req.headers.get('cookie') ?? '').split(';').map((c) => c.trim());
  const read = (name: string) => pairs.find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1) ?? '';
  return { accessToken: read(accessName()), refreshToken: read(refreshName()) };
}

export const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { 'Cache-Control': NO_STORE, ...headers } });

export const notConfigured = () => reply({ error: 'Login não configurado no servidor' }, 503);

const authDown = () => reply({ error: 'Não deu para falar com o servidor de login' }, 502);

/** Set-Cookie repetido: um cabeçalho por cookie. */
export function withCookies(res: Response, setCookies: string[]): Response {
  for (const c of setCookies) res.headers.append('Set-Cookie', c);
  return res;
}

/**
 * Sessão válida pelo access token; se ele expirou, renova pelo refresh token
 * (e devolve os cookies novos). null = não há sessão. Lança se o provedor cair.
 */
export async function resolveSession(req: Request): Promise<{ session: Session; setCookies: string[] } | null> {
  const { accessToken, refreshToken } = readTokens(req);
  const auth = getAuthProvider();
  if (accessToken) {
    const user = await auth.verify(accessToken);
    if (user) return { session: { user, accessToken }, setCookies: [] };
  }
  if (!refreshToken) return null;
  const fresh = await auth.refresh(refreshToken);
  if (!fresh) return null;
  const user = await auth.verify(fresh.accessToken);
  if (!user) return null;
  return { session: { user, accessToken: fresh.accessToken }, setCookies: sessionCookies(fresh) };
}

export type Outcome = { deny: Response } | { session: Session; setCookies: string[] };

export async function authenticate(req: Request): Promise<Outcome> {
  if (!authConfigured()) return { deny: notConfigured() };
  try {
    const found = await resolveSession(req);
    if (found) return found;
  } catch {
    // Provedor fora do ar: não é "deslogado", então os cookies ficam como estão.
    return { deny: authDown() };
  }
  const { accessToken, refreshToken } = readTokens(req);
  const deny = reply({ error: 'Entre com e-mail e senha para continuar', code: 'session' }, 401);
  return { deny: accessToken || refreshToken ? withCookies(deny, sessionCookies(null)) : deny };
}

type Handler = (req: Request, context: Context, session: Session) => Promise<Response>;

/** Só roda o handler com sessão válida, renova os cookies se preciso e impede cache compartilhado. */
export function protect(handler: Handler): (req: Request, context: Context) => Promise<Response> {
  return async (req, context) => {
    const out = await authenticate(req);
    if ('deny' in out) return out.deny;
    const res = await handler(req, context, out.session);
    res.headers.set('Cache-Control', NO_STORE);
    // Cookies que o próprio handler definiu (ex.: troca de senha) valem mais que os da renovação:
    // o navegador guarda o último por nome, e a renovação é da sessão antiga.
    if (res.headers.getSetCookie().length > 0) return res;
    return withCookies(res, out.setCookies);
  };
}

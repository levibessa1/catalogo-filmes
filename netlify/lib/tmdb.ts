const BASE = 'https://api.themoviedb.org/3';
const TTL_MS = 6 * 60 * 60 * 1000;
const TIMEOUT_MS = 4000;

export class TmdbError extends Error {
  constructor(public status: number) {
    super(`TMDB respondeu ${status}`);
  }
}

export class MissingTokenError extends Error {
  constructor() {
    super('TMDB_TOKEN ausente');
  }
}

const cache = new Map<string, { at: number; data: unknown }>();

const inflight = new Map<string, Promise<unknown>>();

export function clearCache(): void {
  cache.clear();
  inflight.clear();
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url: string, token: string): Promise<unknown> {
  const get = () => fetch(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  let res = await get();
  if (res.status === 429) {
    // Limite do TMDB: espera o que ele pedir (até 1s) e tenta mais uma vez.
    const wait = Number(res.headers.get('Retry-After'));
    await sleep(Number.isFinite(wait) && wait >= 0 ? Math.min(wait * 1000, 1000) : 500);
    res = await get();
  }
  if (!res.ok) throw new TmdbError(res.status);
  return res.json();
}

export async function tmdbGet<T>(path: string, params: URLSearchParams = new URLSearchParams()): Promise<T> {
  const token = process.env.TMDB_TOKEN;
  if (!token) throw new MissingTokenError();

  const q = new URLSearchParams(params);
  if (!q.has('language')) q.set('language', 'pt-BR');
  const url = `${BASE}${path}?${q}`;

  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.data as T;

  // Pedidos iguais em andamento (várias fileiras pedindo o mesmo filme) compartilham a chamada.
  let pending = inflight.get(url);
  if (!pending) {
    pending = fetchJson(url, token)
      .then((data) => { cache.set(url, { at: Date.now(), data }); return data; })
      .finally(() => inflight.delete(url));
    inflight.set(url, pending);
  }
  return (await pending) as T;
}

/** Converte erros conhecidos em resposta HTTP JSON. */
export function errorResponse(e: unknown): Response {
  if (e instanceof MissingTokenError) return Response.json({ error: 'Servidor sem TMDB_TOKEN' }, { status: 500 });
  if (e instanceof TmdbError && e.status === 404) return Response.json({ error: 'Filme não encontrado' }, { status: 404 });
  if (e instanceof TmdbError) return Response.json({ error: 'Falha ao consultar o TMDB' }, { status: 502 });
  console.error(e);
  return Response.json({ error: 'Falha ao consultar o TMDB' }, { status: 502 });
}

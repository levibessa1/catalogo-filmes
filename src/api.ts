import { filtersToQuery } from '../shared/filters';
import type { DiscoverResponse, FavoritesResponse, Filters, Meta, MovieDetail, SearchResponse } from '../shared/types';

/** `status` é null quando não há conexão. */
export class ApiError extends Error {
  constructor(message: string, public status: number | null = null, public code: string | null = null) {
    super(message);
  }
}

const sessionListeners = new Set<() => void>();

/** Avisa quando o servidor recusa uma chamada por falta de sessão. Devolve quem cancela o aviso. */
export function onSessionExpired(listener: () => void): () => void {
  sessionListeners.add(listener);
  return () => { sessionListeners.delete(listener); };
}

async function get<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ApiError('Sem conexão', null);
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    if (body.code === 'session') sessionListeners.forEach((notify) => notify());
    throw new ApiError(body.error ?? `Erro ${res.status}`, res.status, body.code ?? null);
  }
  return res.json() as Promise<T>;
}

export const checkSession = () => get<{ ok: true; email: string }>('/api/session');
export const logout = () => get<unknown>('/api/session', { method: 'DELETE' });
export const login = (email: string, password: string) => get<unknown>('/api/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password }),
});
export const changePassword = (currentPassword: string, newPassword: string) => get<unknown>('/api/password', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ currentPassword, newPassword }),
});

/** Só mode, house e ageLimit: o resto dos filtros não interessa aos favoritos. */
function favoritesQuery(f: Filters): URLSearchParams {
  const all = filtersToQuery(f);
  return new URLSearchParams({ mode: all.get('mode')!, house: all.get('house')!, ageLimit: all.get('ageLimit')! });
}

export function fetchFavorites(f: Filters): Promise<FavoritesResponse> {
  return get(`/api/favorites?${favoritesQuery(f)}`);
}

async function writeFavorite(method: 'PUT' | 'DELETE', f: Filters, id: number): Promise<void> {
  await get<unknown>(`/api/favorites/${f.mode}/${id}?${favoritesQuery(f)}`, {
    method,
  });
}

export const addFavorite = (f: Filters, id: number) => writeFavorite('PUT', f, id);
export const removeFavorite = (f: Filters, id: number) => writeFavorite('DELETE', f, id);

export function searchMovies(f: Filters, q: string, signal?: AbortSignal): Promise<SearchResponse> {
  const params = favoritesQuery(f);
  params.set('q', q);
  return get(`/api/search?${params}`, { signal });
}

export function fetchDiscover(f: Filters, page: number): Promise<DiscoverResponse> {
  const q = filtersToQuery(f);
  q.set('page', String(page));
  return get(`/api/discover?${q}`);
}

const HERO_DEADLINE_MS = 4000;

/** `get` com prazo: passado o tempo, aborta (AbortError chega a quem chamou). */
async function getWithDeadline<T>(url: string, ms: number): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await get<T>(url, { signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Lista do destaque: os mais bem avaliados dos últimos 12 meses. */
export function fetchHeroList(f: Filters): Promise<DiscoverResponse> {
  const q = filtersToQuery(f);
  q.set('page', '1');
  q.set('recent', '1');
  return getWithDeadline(`/api/discover?${q}`, HERO_DEADLINE_MS);
}

export function fetchMovie(id: number, houseIds: number[]): Promise<MovieDetail> {
  return get(`/api/movie/${id}?house=${houseIds.join(',')}`);
}

export function fetchMeta(): Promise<Meta> {
  return get('/api/meta');
}

export const img = (path: string | null, size: 'w92' | 'w342' | 'w500' | 'w780' | 'w1280') =>
  path ? `https://image.tmdb.org/t/p/${size}${path}` : null;

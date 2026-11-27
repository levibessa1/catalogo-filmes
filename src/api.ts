import { filtersToQuery } from '../shared/filters';
import type { DiscoverResponse, Filters, Meta, MovieDetail } from '../shared/types';

export class ApiError extends Error {}

async function get<T>(url: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url);
  } catch {
    throw new ApiError('Sem conexão');
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(body.error ?? `Erro ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export function fetchDiscover(f: Filters, page: number): Promise<DiscoverResponse> {
  const q = filtersToQuery(f);
  q.set('page', String(page));
  return get(`/api/discover?${q}`);
}

export function fetchMovie(id: number, houseIds: number[]): Promise<MovieDetail> {
  return get(`/api/movie/${id}?house=${houseIds.join(',')}`);
}

export function fetchMeta(): Promise<Meta> {
  return get('/api/meta');
}

export const img = (path: string | null, size: 'w92' | 'w342' | 'w500' | 'w780' | 'w1280') =>
  path ? `https://image.tmdb.org/t/p/${size}${path}` : null;

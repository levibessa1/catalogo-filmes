import type { MovieRating } from '../shared/types';

export function formatRuntime(min: number | null): string | null {
  if (!min) return null;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h}h${String(m).padStart(2, '0')}` : `${m}min`;
}

export function formatRating(r: MovieRating | null): string | null {
  if (!r) return null;
  return r.source === 'US' ? `${r.value} · classif. EUA` : r.value;
}

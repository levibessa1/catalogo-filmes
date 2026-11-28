import type { FavoriteCard, MovieCard, MovieRating } from '../shared/types';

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

function houseLabel(name: string): string {
  if (name.includes('Prime')) return 'No Prime Video';
  if (name.includes('Netflix')) return 'Na Netflix';
  return `Em ${name}`;
}

/** Texto curto de onde assistir, priorizando os serviços da casa. */
export function whereToWatch(card: FavoriteCard | MovieCard, houseIds: number[]): string {
  if ('stale' in card && card.stale) return 'Sem dados de onde assistir agora';
  const flat = card.providers.flatrate;
  const house = flat.find((p) => houseIds.includes(p.id));
  if (house) return houseLabel(house.name);
  if (flat.length) return `Assinatura: ${flat[0].name}`;
  if (card.providers.rent.length || card.providers.buy.length) return 'Aluguel ou compra';
  return 'Fora dos streamings';
}

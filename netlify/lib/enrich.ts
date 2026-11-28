import { effectiveProviders } from '../../shared/filters';
import { isAllowed, resolveRating, type ReleaseDates } from '../../shared/rating';
import type { AccessType, Filters, MovieCard, MovieRating, ProviderRef } from '../../shared/types';
import { tmdbGet } from './tmdb';

const ACCESS: AccessType[] = ['flatrate', 'rent', 'buy'];

type TmdbProvider = { provider_id: number; provider_name: string; logo_path: string | null };

export interface TmdbMovieDetails {
  id: number;
  title: string;
  release_date?: string;
  poster_path: string | null;
  backdrop_path?: string | null;
  vote_average: number;
  runtime?: number | null;
  overview?: string;
  genres?: { id: number; name: string }[];
  release_dates?: ReleaseDates;
  'watch/providers'?: { results: Record<string, Partial<Record<AccessType, TmdbProvider[]>> & { link?: string }> };
  videos?: { results: { site: string; type: string; key: string; iso_639_1: string | null }[] };
}

const toRef = (p: TmdbProvider): ProviderRef => ({ id: p.provider_id, name: p.provider_name, logoPath: p.logo_path });

export function toMovieCard(d: TmdbMovieDetails, houseIds: number[]): MovieCard {
  const br = d['watch/providers']?.results?.BR ?? {};
  const providers = Object.fromEntries(ACCESS.map((a) => [a, (br[a] ?? []).map(toRef)])) as Record<AccessType, ProviderRef[]>;
  const year = d.release_date ? Number(d.release_date.slice(0, 4)) : NaN;
  return {
    id: d.id,
    title: d.title,
    year: Number.isFinite(year) ? year : null,
    posterPath: d.poster_path,
    backdropPath: d.backdrop_path ?? null,
    voteAverage: d.vote_average,
    runtime: d.runtime ? d.runtime : null,
    rating: resolveRating(d.release_dates),
    providers,
    isHouse: providers.flatrate.some((p) => houseIds.includes(p.id)),
  };
}

/** Família só aceita filme com classificação dentro do limite; Casal aceita tudo. */
export function allowedForMode(rating: MovieRating | null, f: Filters): boolean {
  if (f.mode !== 'familia') return true;
  return rating !== null && isAllowed(rating.value, f.familyAgeLimit);
}

/** Busca os detalhes no TMDB e monta o cartão. */
export async function fetchCard(id: number, houseIds: number[]): Promise<MovieCard> {
  const d = await tmdbGet<TmdbMovieDetails>(`/movie/${id}`, new URLSearchParams({ append_to_response: 'release_dates,watch/providers' }));
  return toMovieCard(d, houseIds);
}

export function keepCard(card: MovieCard, f: Filters): boolean {
  const { providerIds, accessTypes } = effectiveProviders(f);
  const available = accessTypes.some((a) =>
    card.providers[a].some((p) => providerIds.length === 0 || providerIds.includes(p.id)),
  );
  if (!available) return false;
  return allowedForMode(card.rating, f);
}

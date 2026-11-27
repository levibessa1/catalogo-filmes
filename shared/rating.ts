import { BR_SCALE } from './config';
import type { BrRating, MovieRating } from './types';

/** Formato de `release_dates` do TMDB. */
export type ReleaseDates = {
  results: { iso_3166_1: string; release_dates: { certification: string }[] }[];
};

/** Conversão conservadora US → BR (spec). */
const US_TO_BR: Record<string, BrRating> = {
  G: 'L', PG: '10', 'PG-13': '14', R: '16', 'NC-17': '18',
};

const BR_ALIASES: Record<string, BrRating> = { AL: 'L' };

function certsFor(rd: ReleaseDates, country: string): string[] {
  return rd.results
    .filter((r) => r.iso_3166_1 === country)
    .flatMap((r) => r.release_dates.map((d) => d.certification.trim()))
    .filter(Boolean);
}

export function resolveRating(rd: ReleaseDates | undefined): MovieRating | null {
  if (!rd) return null;

  for (const c of certsFor(rd, 'BR')) {
    const value = BR_ALIASES[c] ?? c;
    if (BR_SCALE.includes(value as BrRating)) return { value: value as BrRating, source: 'BR' };
  }
  for (const c of certsFor(rd, 'US')) {
    const value = US_TO_BR[c];
    if (value) return { value, source: 'US', original: c };
  }
  return null;
}

export function isAllowed(rating: BrRating, limit: BrRating): boolean {
  return BR_SCALE.indexOf(rating) <= BR_SCALE.indexOf(limit);
}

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

  // Vários lançamentos (cinema, TV, digital) podem ter classificações diferentes: usa a mais rígida.
  const br = certsFor(rd, 'BR')
    .map((c) => BR_ALIASES[c] ?? c)
    .filter((c): c is BrRating => BR_SCALE.includes(c as BrRating));
  if (br.length) return { value: strictest(br), source: 'BR' };

  const us = certsFor(rd, 'US').filter((c) => US_TO_BR[c]);
  if (us.length) {
    const original = us.reduce((a, b) => (rank(US_TO_BR[b]) > rank(US_TO_BR[a]) ? b : a));
    return { value: US_TO_BR[original], source: 'US', original };
  }
  return null;
}

const rank = (r: BrRating) => BR_SCALE.indexOf(r);
const strictest = (rs: BrRating[]) => rs.reduce((a, b) => (rank(b) > rank(a) ? b : a));

export function isAllowed(rating: BrRating, limit: BrRating): boolean {
  return BR_SCALE.indexOf(rating) <= BR_SCALE.indexOf(limit);
}

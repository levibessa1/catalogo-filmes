import type { BrRating, Filters } from './types';

/** Netflix, Netflix Standard with Ads, Amazon Prime Video, Amazon Prime Video with Ads (TMDB, BR; conferido em 2026-11-27). */
export const HOUSE_PROVIDER_IDS: number[] = [8, 1796, 119, 2100];

export const BR_SCALE: BrRating[] = ['L', '10', '12', '14', '16', '18'];

/** Idade máxima fixa do perfil Família. */
export const FAMILY_AGE_LIMIT: BrRating = '10';

export const PAGE_SIZE = 20;
export const MAX_DISCOVER_PAGES = 5;

export const DEFAULT_FILTERS: Filters = {
  mode: 'familia',
  soNossos: true,
  houseProviderIds: HOUSE_PROVIDER_IDS,
  providerIds: [],
  accessTypes: ['flatrate', 'rent', 'buy'],
  genreIds: [],
  minRating: 6.5,
  minVotes: 500,
  familyAgeLimit: FAMILY_AGE_LIMIT,
};

/** Nota mínima (escala de 10) para a moldura dourada "premium" do pôster. */
export const PREMIUM_MIN_SCORE = 8;

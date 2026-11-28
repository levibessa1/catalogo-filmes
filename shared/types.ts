export type AccessType = 'flatrate' | 'rent' | 'buy';
export type Mode = 'familia' | 'casal';
export type BrRating = 'L' | '10' | '12' | '14' | '16' | '18';

export interface Filters {
  mode: Mode;
  soNossos: boolean;
  houseProviderIds: number[];
  providerIds: number[];
  accessTypes: AccessType[];
  genreIds: number[];
  minRating: number;
  minVotes: number;
  familyAgeLimit: BrRating;
}

export interface ProviderRef {
  id: number;
  name: string;
  logoPath: string | null;
}

export interface MovieRating {
  value: BrRating;
  source: 'BR' | 'US';
  original?: string;
}

export interface MovieCard {
  id: number;
  title: string;
  year: number | null;
  posterPath: string | null;
  backdropPath: string | null;
  voteAverage: number;
  runtime: number | null;
  rating: MovieRating | null;
  providers: Record<AccessType, ProviderRef[]>;
  isHouse: boolean;
}

export interface DiscoverResponse {
  results: MovieCard[];
  nextPage: number | null;
}

export type FavoriteCard = MovieCard & { addedAt: string; stale?: boolean };

export interface FavoritesResponse {
  results: FavoriteCard[];
  writable: boolean;
}

export interface SearchResponse {
  results: MovieCard[];
}

export interface MovieDetail extends MovieCard {
  overview: string;
  genres: string[];
  trailerUrl: string | null;
  tmdbUrl: string;
  justWatchUrl: string | null;
}

export interface Meta {
  providers: ProviderRef[];
  genres: { id: number; name: string }[];
}

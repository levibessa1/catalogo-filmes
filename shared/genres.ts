import type { Mode } from './types';

export interface Genre {
  id: number;
  name: string;
}

const CASAL_GENRES: Genre[] = [
  { id: 28, name: 'Ação' },
  { id: 12, name: 'Aventura' },
  { id: 16, name: 'Animação' },
  { id: 35, name: 'Comédia' },
  { id: 18, name: 'Drama' },
  { id: 14, name: 'Fantasia' },
  { id: 878, name: 'Ficção científica' },
  { id: 10749, name: 'Romance' },
  { id: 53, name: 'Suspense' },
  { id: 27, name: 'Terror' },
  { id: 99, name: 'Documentário' },
];

const FAMILIA_GENRES: Genre[] = [
  { id: 28, name: 'Ação' },
  { id: 12, name: 'Aventura' },
  { id: 16, name: 'Animação' },
  { id: 10751, name: 'Família' },
  { id: 14, name: 'Fantasia' },
  { id: 878, name: 'Ficção científica' },
];

/** Gêneros oferecidos no seletor: no modo família só os infantis. */
export function genresFor(mode: Mode): Genre[] {
  return mode === 'familia' ? FAMILIA_GENRES : CASAL_GENRES;
}

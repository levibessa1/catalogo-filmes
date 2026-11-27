import type { Mode } from './types';

export interface RowDef {
  key: string;
  title: string;
  genreId: number | null;
}

const TOP: RowDef = { key: 'top', title: 'Os mais bem avaliados', genreId: null };

const g = (genreId: number, title: string): RowDef => ({ key: `g${genreId}`, title, genreId });

const ROWS: Record<Mode, RowDef[]> = {
  familia: [TOP, g(16, 'Animação'), g(10751, 'Família'), g(12, 'Aventura'), g(35, 'Comédia'), g(14, 'Fantasia')],
  casal: [
    TOP, g(35, 'Comédia'), g(10749, 'Romance'), g(18, 'Drama'), g(53, 'Suspense'),
    g(28, 'Ação'), g(80, 'Crime'), g(878, 'Ficção científica'),
  ],
};

export function rowsFor(mode: Mode): RowDef[] {
  return ROWS[mode];
}

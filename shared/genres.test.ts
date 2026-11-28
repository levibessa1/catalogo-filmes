import { describe, expect, it } from 'vitest';
import { genresFor } from './genres';

describe('genresFor', () => {
  it('casal: lista tradicional na ordem, com Terror e sem Família', () =>
    expect(genresFor('casal').map((g) => g.name)).toEqual(
      ['Ação', 'Aventura', 'Animação', 'Comédia', 'Drama', 'Fantasia', 'Ficção científica', 'Romance', 'Suspense', 'Terror', 'Documentário']));
  it('casal: IDs do TMDB', () =>
    expect(genresFor('casal').map((g) => g.id)).toEqual([28, 12, 16, 35, 18, 14, 878, 10749, 53, 27, 99]));
  it('família: só os gêneros infantis, na ordem', () =>
    expect(genresFor('familia').map((g) => [g.id, g.name])).toEqual([
      [28, 'Ação'], [12, 'Aventura'], [16, 'Animação'], [10751, 'Família'], [14, 'Fantasia'], [878, 'Ficção científica']]));
});

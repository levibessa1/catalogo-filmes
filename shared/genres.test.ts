import { describe, expect, it } from 'vitest';
import { genresFor } from './genres';

describe('genresFor', () => {
  it('casal: lista tradicional na ordem, com Terror e sem Família', () =>
    expect(genresFor('casal').map((g) => g.name)).toEqual(
      ['Ação', 'Aventura', 'Animação', 'Comédia', 'Drama', 'Fantasia', 'Ficção científica', 'Romance', 'Suspense', 'Terror', 'Documentário']));
  it('casal: IDs do TMDB', () =>
    expect(genresFor('casal').map((g) => g.id)).toEqual([28, 12, 16, 35, 18, 14, 878, 10749, 53, 27, 99]));
  it('família: sem Terror e com Família depois de Animação', () => {
    const names = genresFor('familia').map((g) => g.name);
    expect(names).not.toContain('Terror');
    expect(names.slice(2, 4)).toEqual(['Animação', 'Família']);
    expect(genresFor('familia').find((g) => g.name === 'Família')?.id).toBe(10751);
  });
});

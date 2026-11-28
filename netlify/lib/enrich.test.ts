import { DEFAULT_FILTERS } from '../../shared/config';
import type { Filters } from '../../shared/types';
import { allowedForMode, keepCard, toMovieCard, type TmdbMovieDetails } from './enrich';

const HOUSE = [8, 1796, 119];
const prov = (id: number) => ({ provider_id: id, provider_name: `P${id}`, logo_path: `/p${id}.png` });

export function details(over: Partial<TmdbMovieDetails> & { br?: Record<string, number[]>; cert?: [string, string] } = {}): TmdbMovieDetails {
  const { br, cert, ...rest } = over;
  return {
    id: 1, title: 'Filme', release_date: '2020-05-01', poster_path: '/x.jpg',
    vote_average: 7.6, runtime: 96,
    release_dates: { results: cert ? [{ iso_3166_1: cert[0], release_dates: [{ certification: cert[1] }] }] : [] },
    'watch/providers': {
      results: br ? { BR: Object.fromEntries(Object.entries(br).map(([k, ids]) => [k, ids.map(prov)])) } : {},
    },
    ...rest,
  };
}

const f = (over: Partial<Filters> = {}): Filters => ({ ...DEFAULT_FILTERS, mode: 'casal', ...over });

describe('toMovieCard', () => {
  test('agrupa providers por tipo e converte campos', () => {
    const c = toMovieCard(details({ br: { flatrate: [8], rent: [192] }, cert: ['BR', '12'] }), HOUSE);
    expect(c.providers.flatrate).toEqual([{ id: 8, name: 'P8', logoPath: '/p8.png' }]);
    expect(c.providers.rent.map((p) => p.id)).toEqual([192]);
    expect(c.providers.buy).toEqual([]);
    expect(c).toMatchObject({ id: 1, title: 'Filme', year: 2020, posterPath: '/x.jpg', voteAverage: 7.6, runtime: 96, isHouse: true, rating: { value: '12', source: 'BR' } });
  });

  test('isHouse só com flatrate da casa', () => {
    expect(toMovieCard(details({ br: { rent: [8] } }), HOUSE).isHouse).toBe(false);
  });

  test('runtime 0 e data vazia viram null', () => {
    const c = toMovieCard(details({ runtime: 0, release_date: '' }), HOUSE);
    expect(c.runtime).toBeNull();
    expect(c.year).toBeNull();
  });
});

describe('keepCard', () => {
  const card = (br: Record<string, number[]>, cert?: [string, string]) => toMovieCard(details({ br, cert }), HOUSE);

  test('soNossos: assinatura em outro + aluguel na Netflix => descarta', () => {
    expect(keepCard(card({ flatrate: [337], rent: [8] }), f({ soNossos: true }))).toBe(false);
  });

  test('soNossos: assinatura no Prime => mantém', () => {
    expect(keepCard(card({ flatrate: [119] }), f({ soNossos: true }))).toBe(true);
  });

  test('par serviço+tipo: aluguel no YouTube', () => {
    const filters = f({ soNossos: false, accessTypes: ['rent'], providerIds: [192] });
    expect(keepCard(card({ rent: [192] }), filters)).toBe(true);
    expect(keepCard(card({ buy: [192] }), filters)).toBe(false);
  });

  test('sem serviços escolhidos: qualquer serviço no tipo escolhido', () => {
    expect(keepCard(card({ buy: [2] }), f({ soNossos: false, accessTypes: ['buy'] }))).toBe(true);
  });

  test('sem providers BR => descarta sempre', () => {
    expect(keepCard(card({}), f({ soNossos: false }))).toBe(false);
  });

  test('família respeita o limite e esconde sem classificação', () => {
    const fam = f({ mode: 'familia', soNossos: false, familyAgeLimit: '12' });
    expect(keepCard(card({ flatrate: [8] }, ['BR', '14']), fam)).toBe(false);
    expect(keepCard(card({ flatrate: [8] }, ['BR', '12']), fam)).toBe(true);
    expect(keepCard(card({ flatrate: [8] }), fam)).toBe(false);
    expect(keepCard(card({ flatrate: [8] }), f({ soNossos: false }))).toBe(true);
  });
});

test('toMovieCard preenche backdropPath', () => {
  expect(toMovieCard(details({ backdrop_path: '/b.jpg' }), [8]).backdropPath).toBe('/b.jpg');
  expect(toMovieCard(details(), [8]).backdropPath).toBeNull();
});

describe('allowedForMode', () => {
  test('Casal aceita filme sem classificação', () => {
    expect(allowedForMode(null, { ...DEFAULT_FILTERS, mode: 'casal' })).toBe(true);
  });
  test('Família rejeita sem classificação', () => {
    expect(allowedForMode(null, { ...DEFAULT_FILTERS, mode: 'familia', familyAgeLimit: '12' })).toBe(false);
  });
  test('Família rejeita acima do limite e aceita dentro dele', () => {
    const f: Filters = { ...DEFAULT_FILTERS, mode: 'familia', familyAgeLimit: '12' };
    expect(allowedForMode({ value: '14', source: 'BR' }, f)).toBe(false);
    expect(allowedForMode({ value: '10', source: 'BR' }, f)).toBe(true);
  });
});

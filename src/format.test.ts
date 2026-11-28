import { describe, expect, it } from 'vitest';
import type { FavoriteCard, MovieCard } from '../shared/types';
import { formatScore, isPremium, whereToWatch } from './format';

const HOUSE = [8, 119];
const p = (id: number, name: string) => ({ id, name, logoPath: null });
const card = (providers: Partial<MovieCard['providers']>, over: Partial<FavoriteCard> = {}): FavoriteCard => ({
  id: 1, title: 'X', year: 2020, posterPath: null, backdropPath: null, voteAverage: 7, runtime: 90, rating: null,
  providers: { flatrate: [], rent: [], buy: [], ...providers }, isHouse: false, addedAt: '2026-01-01', ...over,
});

describe('whereToWatch', () => {
  it('Netflix da casa', () => expect(whereToWatch(card({ flatrate: [p(8, 'Netflix')] }), HOUSE)).toBe('Na Netflix'));
  it('Prime da casa', () =>
    expect(whereToWatch(card({ flatrate: [p(119, 'Amazon Prime Video')] }), HOUSE)).toBe('No Prime Video'));
  it('outro serviço', () =>
    expect(whereToWatch(card({ flatrate: [p(337, 'Disney Plus')] }), HOUSE)).toBe('Assinatura: Disney Plus'));
  it('só aluguel', () => expect(whereToWatch(card({ rent: [p(2, 'Apple TV')] }), HOUSE)).toBe('Aluguel ou compra'));
  it('só compra', () => expect(whereToWatch(card({ buy: [p(2, 'Apple TV')] }), HOUSE)).toBe('Aluguel ou compra'));
  it('nada', () => expect(whereToWatch(card({}), HOUSE)).toBe('Fora dos streamings'));
  it('stale', () => expect(whereToWatch(card({}, { stale: true }), HOUSE)).toBe('Sem dados de onde assistir agora'));
  it('serviço da casa tem prioridade', () =>
    expect(whereToWatch(card({ flatrate: [p(337, 'Disney Plus'), p(8, 'Netflix')] }), HOUSE)).toBe('Na Netflix'));
  it('nome genérico da casa', () =>
    expect(whereToWatch(card({ flatrate: [p(5, 'Max')] }), [5])).toBe('Em Max'));
});

describe('formatScore e isPremium', () => {
  it('formatScore corta a segunda casa', () => {
    expect(formatScore(7.95)).toBe('7,9'); expect(formatScore(8)).toBe('8,0');
    expect(formatScore(8.4)).toBe('8,4'); expect(formatScore(7.3)).toBe('7,3'); expect(formatScore(6.999)).toBe('6,9');
  });
  it('isPremium só com nota crua >= 8', () => {
    expect(isPremium(8)).toBe(true); expect(isPremium(8.7)).toBe(true);
    expect(isPremium(7.95)).toBe(false); expect(isPremium(7.999)).toBe(false);
  });
});

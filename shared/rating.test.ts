import { isAllowed, resolveRating, type ReleaseDates } from './rating';

const rd = (entries: Record<string, string[]>): ReleaseDates => ({
  results: Object.entries(entries).map(([iso, certs]) => ({
    iso_3166_1: iso,
    release_dates: certs.map((certification) => ({ certification })),
  })),
});

describe('resolveRating', () => {
  test('BR tem prioridade sobre US', () => {
    expect(resolveRating(rd({ BR: ['12'], US: ['R'] }))).toEqual({ value: '12', source: 'BR' });
  });

  test('BR vazio cai para US convertido', () => {
    expect(resolveRating(rd({ BR: ['', ' '], US: ['PG-13'] }))).toEqual({ value: '14', source: 'US', original: 'PG-13' });
  });

  test.each([
    ['G', 'L'], ['PG', '10'], ['PG-13', '14'], ['R', '16'], ['NC-17', '18'],
  ])('mapeia US %s => BR %s', (us, br) => {
    expect(resolveRating(rd({ US: [us] }))?.value).toBe(br);
  });

  test('ignora certificações BR vazias', () => {
    expect(resolveRating(rd({ BR: ['', 'L'] }))).toEqual({ value: 'L', source: 'BR' });
  });

  test('com várias BR usa a mais rígida', () => {
    expect(resolveRating(rd({ BR: ['12', '14', 'L'] }))).toEqual({ value: '14', source: 'BR' });
  });

  test('com várias US usa a mais rígida', () => {
    expect(resolveRating(rd({ US: ['PG-13', 'R'] }))).toEqual({ value: '16', source: 'US', original: 'R' });
  });

  test('AL vira L', () => {
    expect(resolveRating(rd({ BR: ['AL'] }))?.value).toBe('L');
  });

  test('US NR sem BR => null', () => {
    expect(resolveRating(rd({ US: ['NR'] }))).toBeNull();
  });

  test('sem release_dates => null', () => {
    expect(resolveRating(undefined)).toBeNull();
    expect(resolveRating({ results: [] })).toBeNull();
  });

  test('BR fora da escala cai para US', () => {
    expect(resolveRating(rd({ BR: ['ER'], US: ['PG'] }))).toEqual({ value: '10', source: 'US', original: 'PG' });
  });
});

describe('isAllowed', () => {
  test('compara pela escala BR', () => {
    expect(isAllowed('12', '12')).toBe(true);
    expect(isAllowed('14', '12')).toBe(false);
    expect(isAllowed('L', '10')).toBe(true);
    expect(isAllowed('18', 'L')).toBe(false);
  });
});

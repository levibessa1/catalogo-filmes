import { DEFAULT_FILTERS } from './config';
import { buildDiscoverParams, filtersToQuery, parseFilters, recentRange } from './filters';
import type { Filters } from './types';

const f = (over: Partial<Filters> = {}): Filters => ({ ...DEFAULT_FILTERS, ...over });

describe('parseFilters / filtersToQuery', () => {
  test('roundtrip dos padrões', () => {
    expect(parseFilters(filtersToQuery(DEFAULT_FILTERS))).toEqual({ ok: true, filters: DEFAULT_FILTERS });
  });

  test('roundtrip de valores não padrão', () => {
    const custom = f({ mode: 'casal', soNossos: false, providerIds: [192, 8], accessTypes: ['rent'], genreIds: [16, 10751], minRating: 7, minVotes: 100, familyAgeLimit: '10', houseProviderIds: [8] });
    expect(parseFilters(filtersToQuery(custom))).toEqual({ ok: true, filters: custom });
  });

  test('query vazia => padrões', () => {
    expect(parseFilters(new URLSearchParams())).toEqual({ ok: true, filters: DEFAULT_FILTERS });
  });

  test('access vazio => todos os tipos', () => {
    const r = parseFilters(new URLSearchParams('access='));
    expect(r.ok && r.filters.accessTypes).toEqual(['flatrate', 'rent', 'buy']);
  });

  test.each([
    'mode=x', 'access=free', 'ageLimit=13', 'minRating=11', 'minRating=-1',
    'minVotes=-5', 'providers=abc', 'genres=1.5', 'soNossos=talvez',
    `providers=${Array.from({ length: 31 }, (_, i) => i + 1).join(',')}`,
  ])('rejeita %s', (q) => {
    expect(parseFilters(new URLSearchParams(q)).ok).toBe(false);
  });
});

describe('buildDiscoverParams', () => {
  test('soNossos força serviços da casa e flatrate', () => {
    const p = buildDiscoverParams(f({ soNossos: true, providerIds: [337], accessTypes: ['rent'] }), 1);
    expect(p.get('with_watch_providers')).toBe('8|1796|119|2100');
    expect(p.get('with_watch_monetization_types')).toBe('flatrate');
  });

  test('sem soNossos e sem serviços => sem with_watch_providers', () => {
    const p = buildDiscoverParams(f({ soNossos: false }), 1);
    expect(p.has('with_watch_providers')).toBe(false);
    expect(p.get('with_watch_monetization_types')).toBe('flatrate|rent|buy');
  });

  test('serviços específicos', () => {
    const p = buildDiscoverParams(f({ soNossos: false, providerIds: [192, 8] }), 1);
    expect(p.get('with_watch_providers')).toBe('192|8');
  });

  test('parâmetros fixos e página', () => {
    const p = buildDiscoverParams(DEFAULT_FILTERS, 3);
    expect(p.get('watch_region')).toBe('BR');
    expect(p.get('language')).toBe('pt-BR');
    expect(p.get('sort_by')).toBe('vote_average.desc');
    expect(p.get('vote_count.gte')).toBe('500');
    expect(p.get('vote_average.gte')).toBe('6.5');
    expect(p.get('page')).toBe('3');
    expect(p.get('include_adult')).toBe('false');
  });

  test('gêneros com vírgula; vazio ausente', () => {
    expect(buildDiscoverParams(f({ genreIds: [16, 10751] }), 1).get('with_genres')).toBe('16,10751');
    expect(buildDiscoverParams(f(), 1).has('with_genres')).toBe(false);
  });

  test('nunca envia certification', () => {
    for (const mode of ['familia', 'casal'] as const) {
      const keys = [...buildDiscoverParams(f({ mode }), 1).keys()];
      expect(keys.some((k) => k.startsWith('certification'))).toBe(false);
    }
  });
});

test('house vazio volta para os serviços padrão da casa', () => {
  const r = parseFilters(new URLSearchParams('house='));
  expect(r.ok && r.filters.houseProviderIds).toEqual([8, 1796, 119, 2100]);
});

test('recentRange: últimos 365 dias em UTC', () =>
  expect(recentRange(new Date('2026-11-28T12:00:00Z'))).toEqual({ from: '2025-11-28', to: '2026-11-28' }));
test('buildDiscoverParams com recent usa as datas e no máximo 100 votos', () => {
  const p = buildDiscoverParams({ ...DEFAULT_FILTERS, minVotes: 500 }, 1, { recent: { from: '2025-11-28', to: '2026-11-28' } });
  expect(p.get('primary_release_date.gte')).toBe('2025-11-28');
  expect(p.get('primary_release_date.lte')).toBe('2026-11-28');
  expect(p.get('vote_count.gte')).toBe('100');
});
test('buildDiscoverParams sem recent não muda', () => {
  const p = buildDiscoverParams(DEFAULT_FILTERS, 1);
  expect(p.has('primary_release_date.gte')).toBe(false);
  expect(p.get('vote_count.gte')).toBe(String(DEFAULT_FILTERS.minVotes));
});

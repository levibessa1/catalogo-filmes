import { DEFAULT_FILTERS, HOUSE_PROVIDER_IDS, BR_SCALE, PAGE_SIZE, MAX_DISCOVER_PAGES } from './config';

test('DEFAULT_FILTERS bate com o spec', () => {
  expect(HOUSE_PROVIDER_IDS).toEqual([8, 1796, 119, 2100]);
  expect(DEFAULT_FILTERS).toMatchObject({
    mode: 'familia', soNossos: true,
    houseProviderIds: HOUSE_PROVIDER_IDS, providerIds: [],
    accessTypes: ['flatrate', 'rent', 'buy'], genreIds: [],
    minRating: 6.5, minVotes: 500, familyAgeLimit: '12',
  });
  expect(BR_SCALE).toEqual(['L', '10', '12', '14', '16', '18']);
  expect(PAGE_SIZE).toBe(20);
  expect(MAX_DISCOVER_PAGES).toBe(5);
});

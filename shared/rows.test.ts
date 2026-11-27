import { rowsFor } from './rows';

test('fileiras da Família', () => {
  expect(rowsFor('familia').map((r) => r.genreId)).toEqual([null, 16, 10751, 12, 35, 14]);
});

test('fileiras do Casal', () => {
  expect(rowsFor('casal').map((r) => r.genreId)).toEqual([null, 35, 10749, 18, 53, 28, 80, 878]);
});

test('primeira é "Os mais bem avaliados" e as chaves são únicas', () => {
  for (const mode of ['familia', 'casal'] as const) {
    const rows = rowsFor(mode);
    expect(rows[0].title).toBe('Os mais bem avaliados');
    expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
  }
});

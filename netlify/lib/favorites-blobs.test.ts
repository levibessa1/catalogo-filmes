import { vi } from 'vitest';

const fake = { list: vi.fn(), get: vi.fn() };
vi.mock('@netlify/blobs', () => ({ getStore: () => fake }));

import { getFavoritesStore } from './favorites-store';

const rec = { id: 1, title: 'A', year: null, posterPath: null, backdropPath: null, rating: null, addedAt: 'x' };

describe('blobs store list', () => {
  test('pula blob nulo (apagado) e devolve o resto', async () => {
    fake.list.mockResolvedValue({ blobs: [{ key: 'casal/1' }, { key: 'casal/2' }] });
    fake.get.mockImplementation(async (k: string) => (k === 'casal/1' ? rec : null));
    expect(await getFavoritesStore().list('casal')).toEqual([rec]);
  });

  test('propaga falha de leitura em vez de lista parcial', async () => {
    fake.list.mockResolvedValue({ blobs: [{ key: 'casal/1' }, { key: 'casal/2' }] });
    fake.get.mockImplementation(async (k: string) => { if (k === 'casal/2') throw new Error('503'); return rec; });
    await expect(getFavoritesStore().list('casal')).rejects.toThrow('503');
  });
});

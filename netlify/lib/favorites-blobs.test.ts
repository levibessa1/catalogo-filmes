import { beforeEach, vi } from 'vitest';

const { fake, getStoreMock } = vi.hoisted(() => {
  const fake = { list: vi.fn(), get: vi.fn() };
  return { fake, getStoreMock: vi.fn(() => fake) };
});
vi.mock('@netlify/blobs', () => ({ getStore: getStoreMock }));

import { getFavoritesStore } from './favorites-store';

beforeEach(() => getStoreMock.mockClear());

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

describe('blobs store lifecycle', () => {
  test('getStore é chamado a cada getFavoritesStore (contexto por invocação)', () => {
    getFavoritesStore();
    getFavoritesStore();
    expect(getStoreMock).toHaveBeenCalledTimes(2);
  });
});

describe('blobs store count', () => {
  test('conta chaves do list sem buscar os valores', async () => {
    fake.get.mockClear();
    fake.list.mockResolvedValue({ blobs: [{ key: 'casal/1' }, { key: 'casal/2' }, { key: 'casal/3' }] });
    expect(await getFavoritesStore().count('casal')).toBe(3);
    expect(fake.list).toHaveBeenLastCalledWith({ prefix: 'casal/' });
    expect(fake.get).not.toHaveBeenCalled();
  });
});

import type { FavoriteRecord } from './favorites-store';
import { memoryStore } from './favorites-store';

const rec = (id: number): FavoriteRecord => ({
  id, title: `Filme ${id}`, year: 1999, posterPath: '/p.jpg', backdropPath: null, rating: { value: '14', source: 'BR' },
  addedAt: '2026-01-01T00:00:00.000Z',
});

describe('memoryStore', () => {
  test('put/get separa os perfis', async () => {
    const s = memoryStore();
    await s.put('casal', rec(550));
    expect(await s.get('casal', 550)).toEqual(rec(550));
    expect(await s.get('familia', 550)).toBeNull();
  });

  test('list devolve só os registros do perfil', async () => {
    const s = memoryStore();
    await s.put('casal', rec(550));
    await s.put('familia', rec(10));
    expect((await s.list('casal')).map((r) => r.id)).toEqual([550]);
  });

  test('remove de ID ausente não lança erro', async () => {
    await expect(memoryStore().remove('casal', 999)).resolves.toBeUndefined();
  });

  test('remove apaga o registro', async () => {
    const s = memoryStore();
    await s.put('casal', rec(550));
    await s.remove('casal', 550);
    expect(await s.get('casal', 550)).toBeNull();
  });

  test('gravações simultâneas não se perdem', async () => {
    const s = memoryStore();
    await Promise.all([s.put('casal', rec(550)), s.put('casal', rec(551))]);
    expect((await s.list('casal')).map((r) => r.id).sort()).toEqual([550, 551]);
  });

  test('count conta só o perfil', async () => {
    const s = memoryStore();
    await s.put('casal', rec(550));
    await s.put('casal', rec(551));
    await s.put('familia', rec(10));
    expect(await s.count('casal')).toBe(2);
  });
});

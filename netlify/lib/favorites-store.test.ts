import type { FavoriteRecord } from './favorites-store';
import { fromRow, memoryStore, toRow } from './favorites-store';

const rec = (id: number): FavoriteRecord => ({
  id, title: `Filme ${id}`, year: 1999, posterPath: '/p.jpg', backdropPath: null, rating: { value: '14', source: 'BR' },
  addedAt: '2026-01-01T00:00:00.000Z',
});
const user = () => memoryStore().forUser('u1');

describe('memoryStore', () => {
  test('put/get separa os perfis', async () => {
    const s = user();
    await s.put('casal', rec(550));
    expect(await s.get('casal', 550)).toEqual(rec(550));
    expect(await s.get('familia', 550)).toBeNull();
  });

  test('list devolve só os registros do perfil', async () => {
    const s = user();
    await s.put('casal', rec(550));
    await s.put('familia', rec(10));
    expect((await s.list('casal')).map((r) => r.id)).toEqual([550]);
  });

  test('remove de ID ausente não lança erro', async () => {
    await expect(user().remove('casal', 999)).resolves.toBeUndefined();
  });

  test('remove apaga o registro', async () => {
    const s = user();
    await s.put('casal', rec(550));
    await s.remove('casal', 550);
    expect(await s.get('casal', 550)).toBeNull();
  });

  test('gravações simultâneas não se perdem', async () => {
    const s = user();
    await Promise.all([s.put('casal', rec(550)), s.put('casal', rec(551))]);
    expect((await s.list('casal')).map((r) => r.id).sort()).toEqual([550, 551]);
  });

  test('count conta só o perfil', async () => {
    const s = user();
    await s.put('casal', rec(550));
    await s.put('casal', rec(551));
    await s.put('familia', rec(10));
    expect(await s.count('casal')).toBe(2);
  });

  test('forUser("u2") não enxerga nem apaga as linhas de u1', async () => {
    const m = memoryStore();
    const u1 = m.forUser('u1');
    const u2 = m.forUser('u2');
    await u1.put('casal', rec(550));
    expect(await u2.get('casal', 550)).toBeNull();
    expect(await u2.list('casal')).toEqual([]);
    expect(await u2.count('casal')).toBe(0);
    await u2.remove('casal', 550);
    expect(await u1.get('casal', 550)).toEqual(rec(550));
  });

  test('ids de usuário com prefixo comum não se misturam', async () => {
    const m = memoryStore();
    await m.forUser('u1').put('casal', rec(550));
    expect(await m.forUser('u10').list('casal')).toEqual([]);
    expect(await m.forUser('u').count('casal')).toBe(0);
  });
});

describe('mapeamento linha ↔ FavoriteRecord', () => {
  test('toRow usa snake_case, user_id e mode', () => {
    expect(toRow('u1', 'casal', rec(550))).toEqual({
      user_id: 'u1', mode: 'casal', movie_id: 550, title: 'Filme 550', year: 1999,
      poster_path: '/p.jpg', backdrop_path: null, rating: { value: '14', source: 'BR' },
      added_at: '2026-01-01T00:00:00.000Z',
    });
  });

  test('fromRow volta ao registro, com addedAt em ISO', () => {
    const row = { ...toRow('u1', 'casal', rec(550)), added_at: '2026-01-01T00:00:00+00:00' };
    expect(fromRow(row)).toEqual(rec(550));
  });

  test('fromRow com campos opcionais nulos', () => {
    const row = {
      user_id: 'u1', mode: 'familia', movie_id: 7, title: 'X', year: null, poster_path: null,
      backdrop_path: null, rating: null, added_at: '2026-03-04T05:06:07.123Z',
    };
    expect(fromRow(row)).toEqual({
      id: 7, title: 'X', year: null, posterPath: null, backdropPath: null, rating: null,
      addedAt: '2026-03-04T05:06:07.123Z',
    });
  });

  test('ida e volta preserva o registro', () => {
    expect(fromRow(toRow('u1', 'casal', rec(42)))).toEqual(rec(42));
  });
});

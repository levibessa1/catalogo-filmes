import { getStore } from '@netlify/blobs';
import type { Mode, MovieRating } from '../../shared/types';
import { settleWithLimit } from './concurrency';

export interface FavoriteRecord {
  id: number;
  title: string;
  year: number | null;
  posterPath: string | null;
  backdropPath: string | null;
  rating: MovieRating | null;
  addedAt: string;
}

export interface FavoritesStore {
  list(mode: Mode): Promise<FavoriteRecord[]>;
  count(mode: Mode): Promise<number>;
  get(mode: Mode, id: number): Promise<FavoriteRecord | null>;
  put(mode: Mode, rec: FavoriteRecord): Promise<void>;
  remove(mode: Mode, id: number): Promise<void>;
}

const READ_CONCURRENCY = 8;
const key = (mode: Mode, id: number) => `${mode}/${id}`;

/** Um blob por favorito: gravações simultâneas de aparelhos diferentes não se sobrescrevem. */
function blobsStore(): FavoritesStore {
  const store = getStore({ name: 'favoritos', consistency: 'strong' });
  return {
    async list(mode) {
      const { blobs } = await store.list({ prefix: `${mode}/` });
      const settled = await settleWithLimit(blobs, READ_CONCURRENCY, (b) =>
        store.get(b.key, { type: 'json' }) as Promise<FavoriteRecord | null>,
      );
      // Blob apagado entre o list e o get vem como null (pula); rejeição é falha real (rede/auth/5xx) e não pode virar lista parcial.
      const failed = settled.find((s): s is PromiseRejectedResult => s.status === 'rejected');
      if (failed) throw failed.reason;
      return settled.flatMap((s) => (s.status === 'fulfilled' && s.value ? [s.value] : []));
    },
    async count(mode) {
      const { blobs } = await store.list({ prefix: `${mode}/` });
      return blobs.length;
    },
    async get(mode, id) {
      return ((await store.get(key(mode, id), { type: 'json' })) as FavoriteRecord | null) ?? null;
    },
    async put(mode, rec) {
      await store.setJSON(key(mode, rec.id), rec);
    },
    async remove(mode, id) {
      await store.delete(key(mode, id));
    },
  };
}

/** Store em memória, para testes. */
export function memoryStore(): FavoritesStore {
  const data = new Map<string, FavoriteRecord>();
  return {
    async list(mode) { return [...data.entries()].filter(([k]) => k.startsWith(`${mode}/`)).map(([, v]) => v); },
    async count(mode) { return [...data.keys()].filter((k) => k.startsWith(`${mode}/`)).length; },
    async get(mode, id) { return data.get(key(mode, id)) ?? null; },
    async put(mode, rec) { data.set(key(mode, rec.id), rec); },
    async remove(mode, id) { data.delete(key(mode, id)); },
  };
}

let injected: FavoritesStore | null = null;

/** Cria o store de Blobs a cada chamada (o contexto do Netlify é por invocação), nunca ao importar o módulo. */
export function getFavoritesStore(): FavoritesStore {
  return injected ?? blobsStore();
}

export function setFavoritesStoreForTests(s: FavoritesStore | null): void {
  injected = s;
}

import type { Mode, MovieRating } from '../../shared/types';
import { supabaseFor, type Session } from './auth-provider';

export interface FavoriteRecord {
  id: number;
  title: string;
  year: number | null;
  posterPath: string | null;
  backdropPath: string | null;
  rating: MovieRating | null;
  addedAt: string;
}

/** Favoritos de um único usuário (o store já nasce restrito a ele). */
export interface FavoritesStore {
  list(mode: Mode): Promise<FavoriteRecord[]>;
  count(mode: Mode): Promise<number>;
  get(mode: Mode, id: number): Promise<FavoriteRecord | null>;
  put(mode: Mode, rec: FavoriteRecord): Promise<void>;
  remove(mode: Mode, id: number): Promise<void>;
}

/** Linha da tabela public.favoritos (ver supabase/migrations/20261128_favoritos.sql). */
export interface FavoriteRow {
  user_id: string;
  mode: string;
  movie_id: number;
  title: string;
  year: number | null;
  poster_path: string | null;
  backdrop_path: string | null;
  rating: MovieRating | null;
  added_at: string;
}

const TABLE = 'favoritos';
const COLUMNS = 'user_id, mode, movie_id, title, year, poster_path, backdrop_path, rating, added_at';

export function toRow(userId: string, mode: Mode, rec: FavoriteRecord): FavoriteRow {
  return {
    user_id: userId,
    mode,
    movie_id: rec.id,
    title: rec.title,
    year: rec.year,
    poster_path: rec.posterPath,
    backdrop_path: rec.backdropPath,
    rating: rec.rating,
    added_at: rec.addedAt,
  };
}

/** O Postgres devolve timestamptz como "…+00:00"; normaliza para o ISO de sempre (ordenação por texto). */
export function fromRow(row: FavoriteRow): FavoriteRecord {
  return {
    id: row.movie_id,
    title: row.title,
    year: row.year ?? null,
    posterPath: row.poster_path ?? null,
    backdropPath: row.backdrop_path ?? null,
    rating: row.rating ?? null,
    addedAt: new Date(row.added_at).toISOString(),
  };
}

/** Qualquer erro do Supabase vira exceção; quem chama (favorites.mts) responde 502. */
function check<T>(res: { data: T; error: unknown }): T {
  if (res.error) throw res.error;
  return res.data;
}

/**
 * Tabela no Supabase com o token do próprio usuário: o RLS só deixa ver e mexer nas linhas dele.
 * O filtro por user_id é uma segunda barreira, caso o RLS um dia falhe.
 */
function supabaseStore(session: Session): FavoritesStore {
  const userId = session.user.id;
  const client = supabaseFor(session.accessToken);
  const table = () => client.from(TABLE);
  return {
    async list(mode) {
      const rows = check(await table().select(COLUMNS).eq('user_id', userId).eq('mode', mode));
      return ((rows ?? []) as FavoriteRow[]).map(fromRow);
    },
    async count(mode) {
      const res = await table().select('*', { count: 'exact', head: true }).eq('user_id', userId).eq('mode', mode);
      if (res.error) throw res.error;
      return res.count ?? 0;
    },
    async get(mode, id) {
      const row = check(
        await table().select(COLUMNS).eq('user_id', userId).eq('mode', mode).eq('movie_id', id).maybeSingle(),
      );
      return row ? fromRow(row as FavoriteRow) : null;
    },
    async put(mode, rec) {
      check(await table().upsert(toRow(userId, mode, rec), { onConflict: 'user_id,mode,movie_id' }));
    },
    async remove(mode, id) {
      check(await table().delete().eq('user_id', userId).eq('mode', mode).eq('movie_id', id));
    },
  };
}

/** Store em memória, para testes: um Map com chave `${userId}/${mode}/${id}`. */
export function memoryStore(): { forUser(userId: string): FavoritesStore } {
  const data = new Map<string, FavoriteRecord>();
  return {
    forUser(userId) {
      const prefix = (mode: Mode) => `${userId}/${mode}/`;
      const key = (mode: Mode, id: number) => `${prefix(mode)}${id}`;
      return {
        async list(mode) { return [...data.entries()].filter(([k]) => k.startsWith(prefix(mode))).map(([, v]) => v); },
        async count(mode) { return [...data.keys()].filter((k) => k.startsWith(prefix(mode))).length; },
        async get(mode, id) { return data.get(key(mode, id)) ?? null; },
        async put(mode, rec) { data.set(key(mode, rec.id), rec); },
        async remove(mode, id) { data.delete(key(mode, id)); },
      };
    },
  };
}

let injected: ReturnType<typeof memoryStore> | null = null;

/** Store já restrito ao usuário da sessão; criado a cada chamada, nunca ao importar o módulo. */
export function getFavoritesStore(session: Session): FavoritesStore {
  return injected ? injected.forUser(session.user.id) : supabaseStore(session);
}

export function setFavoritesStoreForTests(s: ReturnType<typeof memoryStore> | null): void {
  injected = s;
}

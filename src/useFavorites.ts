import { useCallback, useEffect, useRef, useState } from 'react';
import type { FavoriteCard, Filters, MovieCard } from '../shared/types';
import { addFavorite, ApiError, fetchFavorites, removeFavorite } from './api';

export interface FavoritesState {
  items: FavoriteCard[];
  loading: boolean;
  error: string | null;
  isFavorite(id: number): boolean;
  toggle(card: MovieCard): void;
  notice: string | null;
  dismissNotice(): void;
  reload(): void;
}

const SAVE_ERROR = 'Não deu para salvar. Tente de novo.';

function noticeFor(status: number | null): string {
  if (status === 422) return 'Esse filme passa do limite de idade da Família.';
  if (status === 409) return 'Limite de 200 favoritos';
  return SAVE_ERROR;
}

export function useFavorites(filters: Filters): FavoritesState {
  const [items, setItems] = useState<FavoriteCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const filtersRef = useRef(filters);
  filtersRef.current = filters;
  const itemsRef = useRef(items);
  const loadId = useRef(0);
  const inFlight = useRef(new Map<number, { op: 'add' | 'remove'; card: FavoriteCard }>());
  const profileKey = `${filters.mode}|${filters.familyAgeLimit}|${filters.houseProviderIds.join(',')}`;
  const profileKeyRef = useRef(profileKey);
  profileKeyRef.current = profileKey;

  const setBoth = (next: FavoriteCard[]) => {
    itemsRef.current = next;
    setItems(next);
  };

  const load = useCallback((clear: boolean) => {
    const id = ++loadId.current;
    if (clear) {
      itemsRef.current = [];
      setItems([]);
    }
    setLoading(true);
    setError(null);
    fetchFavorites(filtersRef.current).then(
      (res) => {
        if (id !== loadId.current) return;
        // Reaplica as gravações em andamento sobre a lista recém-carregada.
        let next = res.results;
        inFlight.current.forEach(({ op, card }, cid) => {
          const rest = next.filter((i) => i.id !== cid);
          next = op === 'add' ? [card, ...rest] : rest;
        });
        itemsRef.current = next;
        setItems(next);
        setLoading(false);
      },
      () => {
        if (id !== loadId.current) return;
        setError('Não deu para carregar os favoritos.');
        setLoading(false);
      },
    );
  }, []);

  const houseKey = filters.houseProviderIds.join(',');
  useEffect(() => {
    inFlight.current.clear();
    load(true);
    return () => { loadId.current++; };
  }, [filters.mode, filters.familyAgeLimit, houseKey, load]);

  const write = useCallback(async (card: MovieCard) => {
    const f = filtersRef.current;
    const key = profileKeyRef.current;
    const before = itemsRef.current;
    const index = before.findIndex((i) => i.id === card.id);
    const adding = index < 0;
    const removed = adding ? null : before[index];
    const added: FavoriteCard = { ...card, addedAt: new Date().toISOString() };
    const entry = { op: adding ? 'add' : 'remove', card: adding ? added : removed! } as const;
    inFlight.current.set(card.id, entry);
    setBoth(adding ? [added, ...before] : before.filter((i) => i.id !== card.id));
    setNotice(null);
    try {
      await (adding ? addFavorite(f, card.id) : removeFavorite(f, card.id));
    } catch (e) {
      const status = e instanceof ApiError ? e.status : null;
      // Desfaz só este filme; se o perfil mudou durante a gravação, a lista já é outra.
      if (key === profileKeyRef.current) {
        const cur = itemsRef.current.filter((i) => i.id !== card.id);
        if (adding) setBoth(cur);
        else cur.splice(Math.min(index, cur.length), 0, removed!), setBoth(cur);
      }
      // Sessão encerrada: o AuthGate volta ao login.
      if (e instanceof ApiError && e.code === 'session') return;
      setNotice(noticeFor(status));
    } finally {
      if (inFlight.current.get(card.id) === entry) inFlight.current.delete(card.id);
    }
  }, []);

  const toggle = useCallback((card: MovieCard) => {
    if (inFlight.current.has(card.id)) return;
    void write(card);
  }, [write]);

  return {
    items, loading, error, notice,
    isFavorite: (id) => items.some((i) => i.id === id),
    toggle,
    dismissNotice: () => setNotice(null),
    reload: () => load(false),
  };
}

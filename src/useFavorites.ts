import { useCallback, useEffect, useRef, useState } from 'react';
import type { FavoriteCard, Filters, MovieCard } from '../shared/types';
import { addFavorite, ApiError, fetchFavorites, removeFavorite } from './api';
import { clearHouseCode, loadHouseCode, saveHouseCode } from './houseCode';

export interface FavoritesState {
  items: FavoriteCard[];
  loading: boolean;
  error: string | null;
  writable: boolean;
  isFavorite(id: number): boolean;
  toggle(card: MovieCard): void;
  needsCode: boolean;
  wrongCode: boolean;
  submitCode(code: string): void;
  cancelCode(): void;
  notice: string | null;
  dismissNotice(): void;
  reload(): void;
}

const SAVE_ERROR = 'Não deu para salvar. Tente de novo.';

function noticeFor(status: number | null): string {
  if (status === 422) return 'Esse filme passa do limite de idade da Família.';
  if (status === 409) return 'Limite de 200 favoritos';
  if (status === 503) return 'Favoritos indisponíveis no momento.';
  return SAVE_ERROR;
}

export function useFavorites(filters: Filters): FavoritesState {
  const [items, setItems] = useState<FavoriteCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [writable, setWritable] = useState(true);
  const [needsCode, setNeedsCode] = useState(false);
  const [wrongCode, setWrongCode] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const filtersRef = useRef(filters);
  filtersRef.current = filters;
  const itemsRef = useRef(items);
  const writableRef = useRef(writable);
  writableRef.current = writable;
  const loadId = useRef(0);
  const pending = useRef<MovieCard | null>(null);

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
        itemsRef.current = res.results;
        setItems(res.results);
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
    load(true);
    return () => { loadId.current++; };
  }, [filters.mode, filters.familyAgeLimit, houseKey, load]);

  const write = useCallback(async (card: MovieCard, code: string) => {
    const before = itemsRef.current;
    const adding = !before.some((i) => i.id === card.id);
    const f = filtersRef.current;
    const id = loadId.current;
    setBoth(adding
      ? [{ ...card, addedAt: new Date().toISOString() }, ...before]
      : before.filter((i) => i.id !== card.id));
    setNotice(null);
    try {
      await (adding ? addFavorite(f, card.id, code) : removeFavorite(f, card.id, code));
    } catch (e) {
      const status = e instanceof ApiError ? e.status : null;
      // Se a lista mudou (perfil trocado) durante a gravação, não há o que desfazer.
      if (id === loadId.current) setBoth(before);
      if (status === 401) {
        clearHouseCode();
        pending.current = card;
        setWrongCode(true);
        setNeedsCode(true);
        return;
      }
      if (status === 503) setWritable(false);
      setNotice(noticeFor(status));
    }
  }, []);

  const toggle = useCallback((card: MovieCard) => {
    if (!writableRef.current) return;
    const code = loadHouseCode();
    if (!code) {
      pending.current = card;
      setWrongCode(false);
      setNeedsCode(true);
      return;
    }
    void write(card, code);
  }, [write]);

  const submitCode = useCallback((code: string) => {
    saveHouseCode(code);
    const saved = loadHouseCode();
    if (!saved) return;
    setNeedsCode(false);
    setWrongCode(false);
    const card = pending.current;
    pending.current = null;
    if (card && writableRef.current) void write(card, saved);
  }, [write]);

  const cancelCode = useCallback(() => {
    pending.current = null;
    setNeedsCode(false);
    setWrongCode(false);
  }, []);

  return {
    items, loading, error, writable, needsCode, wrongCode, notice,
    isFavorite: (id) => items.some((i) => i.id === id),
    toggle, submitCode, cancelCode,
    dismissNotice: () => setNotice(null),
    reload: () => load(false),
  };
}

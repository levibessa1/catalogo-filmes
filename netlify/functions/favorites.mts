import type { Config, Context } from '@netlify/functions';
import { parseFilters } from '../../shared/filters';
import type { FavoriteCard, FavoritesResponse, Mode } from '../../shared/types';
import { protect } from '../lib/auth';
import { settleWithLimit } from '../lib/concurrency';
import { allowedForMode, fetchCard } from '../lib/enrich';
import { getFavoritesStore, type FavoriteRecord } from '../lib/favorites-store';
import { checkHouseCode, houseCodeConfigured } from '../lib/house-code';
import { errorResponse } from '../lib/tmdb';

const MAX_FAVORITES = 200;
const MODES: Mode[] = ['familia', 'casal'];
const DETAIL_CONCURRENCY = 8;
const DEFAULT_BUDGET_MS = 6000;

/** Falha do Blobs (rede/auth/5xx): 502 próprio, distinto dos erros do TMDB. */
class StoreError extends Error {}
async function viaStore<T>(op: () => Promise<T>): Promise<T> {
  try {
    return await op();
  } catch (e) {
    console.error('Falha no store de favoritos', e);
    throw new StoreError('store');
  }
}
const handleError = (e: unknown) => (e instanceof StoreError ? fail('Falha ao acessar os favoritos', 502) : errorResponse(e));

const fail = (error: string, status: number) => Response.json({ error }, { status });

/** Exige o código da casa; devolve a resposta de erro, ou null se estiver tudo certo. */
function guardHouseCode(req: Request): Response | null {
  const check = checkHouseCode(req);
  if (check === 'missing') return fail('Favoritos desativados: configure HOUSE_CODE', 503);
  if (check === 'wrong') return fail('Código da casa inválido', 401);
  return null;
}

async function putFavorite(req: Request, mode: Mode, id: number): Promise<Response> {
  const query = new URL(req.url).searchParams;
  const parsed = parseFilters(new URLSearchParams({
    mode,
    house: query.get('house') ?? '',
    ...(query.has('ageLimit') ? { ageLimit: query.get('ageLimit') ?? '' } : {}),
  }));
  if (!parsed.ok) return fail(parsed.error, 400);

  try {
    const card = await fetchCard(id, parsed.filters.houseProviderIds);
    if (!allowedForMode(card.rating, parsed.filters)) {
      return fail('Filme sem classificação ou acima do limite de idade da Família', 422);
    }
    const store = await viaStore(async () => getFavoritesStore());
    const existing = await viaStore(() => store.get(mode, id));
    if (!existing && (await viaStore(() => store.count(mode))) >= MAX_FAVORITES) {
      return fail(`Limite de ${MAX_FAVORITES} favoritos`, 409);
    }
    const rec: FavoriteRecord = {
      id: card.id,
      title: card.title,
      year: card.year,
      posterPath: card.posterPath,
      backdropPath: card.backdropPath,
      rating: card.rating,
      addedAt: existing?.addedAt ?? new Date().toISOString(),
    };
    await viaStore(() => store.put(mode, rec));
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}

async function deleteFavorite(mode: Mode, id: number): Promise<Response> {
  try {
    await viaStore(async () => getFavoritesStore().remove(mode, id));
    return Response.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}

/** Cartão montado só com a cópia guardada, quando o TMDB falha ou estoura o orçamento. */
function staleCard(r: FavoriteRecord): FavoriteCard {
  return {
    id: r.id,
    title: r.title,
    year: r.year,
    posterPath: r.posterPath,
    backdropPath: r.backdropPath,
    voteAverage: 0,
    runtime: null,
    rating: r.rating,
    providers: { flatrate: [], rent: [], buy: [] },
    isHouse: false,
    stale: true,
    addedAt: r.addedAt,
  };
}

async function listFavorites(req: Request): Promise<Response> {
  const parsed = parseFilters(new URL(req.url).searchParams);
  if (!parsed.ok) return fail(parsed.error, 400);
  const f = parsed.filters;
  if (f.mode !== 'familia' && f.mode !== 'casal') return fail(`mode inválido "${f.mode}"`, 400);

  const budget = Number(process.env.FAVORITES_BUDGET_MS) || DEFAULT_BUDGET_MS;
  const deadline = Date.now() + budget;
  const timers: ReturnType<typeof setTimeout>[] = [];
  try {
    const records = (await viaStore(async () => getFavoritesStore().list(f.mode))).sort((a, b) => b.addedAt.localeCompare(a.addedAt));
    const settled = await settleWithLimit(records, DETAIL_CONCURRENCY, async (r): Promise<FavoriteCard> => {
      const left = deadline - Date.now();
      if (left <= 0) return staleCard(r);
      const timeout = new Promise<null>((resolve) => timers.push(setTimeout(() => resolve(null), left)));
      try {
        const card = await Promise.race([fetchCard(r.id, f.houseProviderIds), timeout]);
        return card ? { ...card, addedAt: r.addedAt } : staleCard(r);
      } catch {
        return staleCard(r);
      }
    });
    const results = settled
      .map((s, i) => (s.status === 'fulfilled' ? s.value : staleCard(records[i])))
      .filter((c) => allowedForMode(c.rating, f));
    const body: FavoritesResponse = { results, writable: houseCodeConfigured() };
    return Response.json(body);
  } catch (e) {
    return handleError(e);
  } finally {
    timers.forEach(clearTimeout);
  }
}

export default protect(async (req: Request, context: Context): Promise<Response> => {
  if (req.method === 'GET' && !context.params?.mode) return listFavorites(req);
  if (req.method !== 'PUT' && req.method !== 'DELETE') return fail('Método não permitido', 405);

  const mode = context.params?.mode ?? '';
  const idRaw = context.params?.id ?? '';
  if (!MODES.includes(mode as Mode)) return fail(`mode inválido "${mode}"`, 400);
  if (!/^\d+$/.test(idRaw)) return fail(`id inválido "${idRaw}"`, 400);

  const denied = guardHouseCode(req);
  if (denied) return denied;

  return req.method === 'PUT'
    ? putFavorite(req, mode as Mode, Number(idRaw))
    : deleteFavorite(mode as Mode, Number(idRaw));
});

export const config: Config = {
  path: ['/api/favorites', '/api/favorites/:mode/:id'],
  // Contra adivinhação do código da casa; folga para o uso normal.
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};

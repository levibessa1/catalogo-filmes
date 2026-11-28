import type { Config, Context } from '@netlify/functions';
import { parseFilters } from '../../shared/filters';
import type { Mode } from '../../shared/types';
import { allowedForMode, fetchCard } from '../lib/enrich';
import { getFavoritesStore, type FavoriteRecord } from '../lib/favorites-store';
import { checkHouseCode } from '../lib/house-code';
import { errorResponse } from '../lib/tmdb';

const MAX_FAVORITES = 200;
const MODES: Mode[] = ['familia', 'casal'];

const fail = (error: string, status: number) => Response.json({ error }, { status });

/** Exige o código da casa; devolve a resposta de erro, ou null se estiver tudo certo. */
function guardHouseCode(req: Request): Response | null {
  const check = checkHouseCode(req);
  if (check === 'missing') return fail('Servidor sem código da casa: configure HOUSE_CODE', 503);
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
    const store = getFavoritesStore();
    const existing = await store.get(mode, id);
    if (!existing && (await store.list(mode)).length >= MAX_FAVORITES) {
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
    await store.put(mode, rec);
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

async function deleteFavorite(mode: Mode, id: number): Promise<Response> {
  try {
    await getFavoritesStore().remove(mode, id);
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

export default async (req: Request, context: Context): Promise<Response> => {
  // GET (lista) entra na Task 3.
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
};

export const config: Config = { path: ['/api/favorites', '/api/favorites/:mode/:id'] };

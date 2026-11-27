import type { Config } from '@netlify/functions';
import { MAX_DISCOVER_PAGES, PAGE_SIZE } from '../../shared/config';
import { buildDiscoverParams, parseFilters } from '../../shared/filters';
import type { DiscoverResponse, MovieCard } from '../../shared/types';
import { keepCard, toMovieCard, type TmdbMovieDetails } from '../lib/enrich';
import { MissingTokenError, errorResponse, tmdbGet } from '../lib/tmdb';

type DiscoverPage = { total_pages: number; results: { id: number }[] };

/** Limita detalhes simultâneos para não estourar o limite de chamadas do TMDB. */
const DETAIL_CONCURRENCY = 8;

async function settleWithLimit<I, O>(items: I[], limit: number, fn: (item: I) => Promise<O>): Promise<PromiseSettledResult<O>[]> {
  const out: PromiseSettledResult<O>[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      try { out[i] = { status: 'fulfilled', value: await fn(items[i]) }; }
      catch (reason) { out[i] = { status: 'rejected', reason }; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

export default async (req: Request): Promise<Response> => {
  const q = new URL(req.url).searchParams;
  const parsed = parseFilters(q);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });
  const f = parsed.filters;

  const pageRaw = q.get('page') ?? '1';
  if (!/^\d+$/.test(pageRaw) || Number(pageRaw) < 1 || Number(pageRaw) > 500) {
    return Response.json({ error: `page inválida "${pageRaw}"` }, { status: 400 });
  }
  const start = Number(pageRaw);

  try {
    const results: MovieCard[] = [];
    let page = start;
    let nextPage: number | null = null;

    for (let scanned = 0; scanned < MAX_DISCOVER_PAGES; scanned++, page++) {
      const disc = await tmdbGet<DiscoverPage>('/discover/movie', buildDiscoverParams(f, page));
      // Um filme com erro (removido, 429...) é pulado; só o discover derruba a página.
      const settled = await settleWithLimit(disc.results, DETAIL_CONCURRENCY, (r) =>
        tmdbGet<TmdbMovieDetails>(`/movie/${r.id}`, new URLSearchParams({ append_to_response: 'release_dates,watch/providers' })),
      );
      for (const s of settled) {
        if (s.status === 'rejected') {
          if (s.reason instanceof MissingTokenError) throw s.reason;
          continue;
        }
        const card = toMovieCard(s.value, f.houseProviderIds);
        if (keepCard(card, f)) results.push(card);
      }
      const lastPage = Math.min(disc.total_pages, 500);
      nextPage = page < lastPage ? page + 1 : null;
      // Não corta a página do TMDB no meio: devolve tudo dela e avança.
      if (results.length >= PAGE_SIZE || nextPage === null) break;
    }

    const body: DiscoverResponse = { results, nextPage };
    return Response.json(body);
  } catch (e) {
    return errorResponse(e);
  }
};

export const config: Config = { path: '/api/discover' };

import type { Config } from '@netlify/functions';
import { MAX_DISCOVER_PAGES, PAGE_SIZE } from '../../shared/config';
import { buildDiscoverParams, parseFilters, recentRange } from '../../shared/filters';
import type { DiscoverResponse, MovieCard } from '../../shared/types';
import { protect } from '../lib/auth';
import { settleWithLimit } from '../lib/concurrency';
import { fetchCard, keepCard } from '../lib/enrich';
import { MissingTokenError, errorResponse, tmdbGet } from '../lib/tmdb';

type DiscoverPage = { total_pages: number; results: { id: number }[] };

/** Limita detalhes simultâneos para não estourar o limite de chamadas do TMDB. */
const DETAIL_CONCURRENCY = 8;
const RECENT_MAX_PAGES = 2;

export default protect(async (req: Request): Promise<Response> => {
  const q = new URL(req.url).searchParams;
  const parsed = parseFilters(q);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });
  const f = parsed.filters;

  const pageRaw = q.get('page') ?? '1';
  if (!/^\d+$/.test(pageRaw) || Number(pageRaw) < 1 || Number(pageRaw) > 500) {
    return Response.json({ error: `page inválida "${pageRaw}"` }, { status: 400 });
  }
  const start = Number(pageRaw);

  const recentRaw = q.get('recent');
  if (recentRaw !== null && recentRaw !== '1' && recentRaw !== '0') {
    return Response.json({ error: `recent inválido "${recentRaw}"` }, { status: 400 });
  }
  const recent = recentRaw === '1' ? recentRange(new Date()) : undefined;

  // O destaque só precisa de um punhado de filmes: varre menos páginas.
  const maxPages = recent ? RECENT_MAX_PAGES : MAX_DISCOVER_PAGES;

  try {
    const results: MovieCard[] = [];
    let page = start;
    let nextPage: number | null = null;

    for (let scanned = 0; scanned < maxPages; scanned++, page++) {
      const disc = await tmdbGet<DiscoverPage>('/discover/movie', buildDiscoverParams(f, page, { recent }));
      // Um filme com erro (removido, 429...) é pulado; só o discover derruba a página.
      const settled = await settleWithLimit(disc.results, DETAIL_CONCURRENCY, (r) =>
        fetchCard(r.id, f.houseProviderIds),
      );
      for (const s of settled) {
        if (s.status === 'rejected') {
          if (s.reason instanceof MissingTokenError) throw s.reason;
          continue;
        }
        const card = s.value;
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
});

export const config: Config = { path: '/api/discover' };

import type { Config } from '@netlify/functions';
import { parseFilters } from '../../shared/filters';
import type { MovieCard, SearchResponse } from '../../shared/types';
import { protect } from '../lib/auth';
import { settleWithLimit } from '../lib/concurrency';
import { allowedForMode, fetchCard } from '../lib/enrich';
import { MissingTokenError, errorResponse, tmdbGet } from '../lib/tmdb';

const DETAIL_CONCURRENCY = 8;

export default protect(async (req: Request): Promise<Response> => {
  const query = new URL(req.url).searchParams;
  const parsed = parseFilters(query);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });
  const f = parsed.filters;

  const q = (query.get('q') ?? '').trim();
  if (q.length < 2 || q.length > 100) {
    return Response.json({ error: 'q deve ter de 2 a 100 caracteres' }, { status: 400 });
  }

  try {
    const found = await tmdbGet<{ results: { id: number }[] }>(
      '/search/movie',
      new URLSearchParams({ query: q, language: 'pt-BR', include_adult: 'false', page: '1' }),
    );
    // Um detalhe que falha é pulado; só a busca (ou o token) derruba a resposta.
    const settled = await settleWithLimit(found.results, DETAIL_CONCURRENCY, (r) => fetchCard(r.id, f.houseProviderIds));
    const results: MovieCard[] = [];
    for (const s of settled) {
      if (s.status === 'rejected') {
        if (s.reason instanceof MissingTokenError) throw s.reason;
        continue;
      }
      if (allowedForMode(s.value.rating, f)) results.push(s.value);
    }
    const body: SearchResponse = { results };
    return Response.json(body);
  } catch (e) {
    return errorResponse(e);
  }
});

export const config: Config = { path: '/api/search' };

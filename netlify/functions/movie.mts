import type { Config, Context } from '@netlify/functions';
import { parseFilters } from '../../shared/filters';
import type { MovieDetail } from '../../shared/types';
import { protect } from '../lib/auth';
import { toMovieCard, type TmdbMovieDetails } from '../lib/enrich';
import { errorResponse, tmdbGet } from '../lib/tmdb';

function pickTrailer(videos: TmdbMovieDetails['videos']): string | null {
  const trailers = (videos?.results ?? []).filter((v) => v.site === 'YouTube' && v.type === 'Trailer');
  const best = trailers.find((v) => v.iso_639_1 === 'pt') ?? trailers[0];
  return best ? `https://www.youtube.com/watch?v=${best.key}` : null;
}

export default protect(async (req: Request, context: Context): Promise<Response> => {
  const id = context.params?.id ?? '';
  if (!/^\d+$/.test(id)) return Response.json({ error: `id inválido "${id}"` }, { status: 400 });

  const parsed = parseFilters(new URLSearchParams({ house: new URL(req.url).searchParams.get('house') ?? '' }));
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });

  try {
    const d = await tmdbGet<TmdbMovieDetails>(`/movie/${id}`, new URLSearchParams({
      append_to_response: 'release_dates,watch/providers,videos',
      include_video_language: 'pt,en,null',
    }));
    const body: MovieDetail = {
      ...toMovieCard(d, parsed.filters.houseProviderIds),
      overview: d.overview ?? '',
      genres: (d.genres ?? []).map((g) => g.name),
      trailerUrl: pickTrailer(d.videos),
      tmdbUrl: `https://www.themoviedb.org/movie/${d.id}`,
      justWatchUrl: d['watch/providers']?.results?.BR?.link ?? null,
    };
    return Response.json(body);
  } catch (e) {
    return errorResponse(e);
  }
});

export const config: Config = { path: '/api/movie/:id' };

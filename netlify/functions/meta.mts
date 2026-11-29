import type { Config } from '@netlify/functions';
import type { Meta } from '../../shared/types';
import { protect } from '../lib/auth';
import { errorResponse, tmdbGet } from '../lib/tmdb';

type ProvidersList = {
  results: { provider_id: number; provider_name: string; logo_path: string | null; display_priority: number; display_priorities?: Record<string, number> }[];
};
type GenreList = { genres: { id: number; name: string }[] };

export default protect(async (_req: Request): Promise<Response> => {
  try {
    const [prov, gen] = await Promise.all([
      tmdbGet<ProvidersList>('/watch/providers/movie', new URLSearchParams({ watch_region: 'BR' })),
      tmdbGet<GenreList>('/genre/movie/list'),
    ]);
    const prio = (p: ProvidersList['results'][number]) => p.display_priorities?.BR ?? p.display_priority;
    const body: Meta = {
      providers: [...prov.results]
        .sort((a, b) => prio(a) - prio(b))
        .map((p) => ({ id: p.provider_id, name: p.provider_name, logoPath: p.logo_path })),
      genres: gen.genres,
    };
    return Response.json(body);
  } catch (e) {
    return errorResponse(e);
  }
});

export const config: Config = { path: '/api/meta' };

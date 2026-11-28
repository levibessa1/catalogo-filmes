import { BR_SCALE, DEFAULT_FILTERS } from './config';
import type { AccessType, BrRating, Filters, Mode } from './types';

const ACCESS_TYPES: AccessType[] = ['flatrate', 'rent', 'buy'];
const MODES: Mode[] = ['familia', 'casal'];
const MAX_IDS = 30;

type ParseResult = { ok: true; filters: Filters } | { ok: false; error: string };

const join = (xs: (string | number)[]) => xs.join(',');

export function filtersToQuery(f: Filters): URLSearchParams {
  return new URLSearchParams({
    mode: f.mode,
    soNossos: f.soNossos ? '1' : '0',
    house: join(f.houseProviderIds),
    providers: join(f.providerIds),
    access: join(f.accessTypes),
    genres: join(f.genreIds),
    minRating: String(f.minRating),
    minVotes: String(f.minVotes),
    ageLimit: f.familyAgeLimit,
  });
}

class Invalid extends Error {}

function parseIds(raw: string | null, fallback: number[], name: string): number[] {
  if (raw === null) return fallback;
  if (raw.trim() === '') return [];
  const parts = raw.split(',');
  if (parts.length > MAX_IDS) throw new Invalid(`${name}: no máximo ${MAX_IDS} itens`);
  return parts.map((p) => {
    if (!/^\d+$/.test(p.trim()) || Number(p) <= 0) throw new Invalid(`${name}: ID inválido "${p}"`);
    return Number(p);
  });
}

/** Lista vazia de serviços da casa faria "Só os nossos" virar "todos" — volta ao padrão. */
const orDefault = (ids: number[], fallback: number[]) => (ids.length ? ids : fallback);

function parseNumber(raw: string | null, fallback: number, name: string, min: number, max: number): number {
  if (raw === null || raw.trim() === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min || n > max) throw new Invalid(`${name}: valor inválido "${raw}"`);
  return n;
}

export function parseFilters(q: URLSearchParams): ParseResult {
  try {
    const mode = q.get('mode') ?? DEFAULT_FILTERS.mode;
    if (!MODES.includes(mode as Mode)) throw new Invalid(`mode inválido "${mode}"`);

    const soRaw = q.get('soNossos');
    if (soRaw !== null && soRaw !== '1' && soRaw !== '0') throw new Invalid(`soNossos inválido "${soRaw}"`);
    const soNossos = soRaw === null ? DEFAULT_FILTERS.soNossos : soRaw === '1';

    const accessRaw = q.get('access');
    let accessTypes = DEFAULT_FILTERS.accessTypes;
    if (accessRaw !== null && accessRaw.trim() !== '') {
      accessTypes = accessRaw.split(',').map((a) => {
        if (!ACCESS_TYPES.includes(a as AccessType)) throw new Invalid(`access inválido "${a}"`);
        return a as AccessType;
      });
    }

    const age = q.get('ageLimit') ?? DEFAULT_FILTERS.familyAgeLimit;
    if (!BR_SCALE.includes(age as BrRating)) throw new Invalid(`ageLimit inválido "${age}"`);

    return {
      ok: true,
      filters: {
        mode: mode as Mode,
        soNossos,
        houseProviderIds: orDefault(parseIds(q.get('house'), DEFAULT_FILTERS.houseProviderIds, 'house'), DEFAULT_FILTERS.houseProviderIds),
        providerIds: parseIds(q.get('providers'), DEFAULT_FILTERS.providerIds, 'providers'),
        accessTypes,
        genreIds: parseIds(q.get('genres'), DEFAULT_FILTERS.genreIds, 'genres'),
        minRating: parseNumber(q.get('minRating'), DEFAULT_FILTERS.minRating, 'minRating', 0, 10),
        minVotes: parseNumber(q.get('minVotes'), DEFAULT_FILTERS.minVotes, 'minVotes', 0, 1e9),
        familyAgeLimit: age as BrRating,
      },
    };
  } catch (e) {
    if (e instanceof Invalid) return { ok: false, error: e.message };
    throw e;
  }
}

/** Serviços e tipos de acesso efetivos, aplicando a regra "Só os nossos". */
export function effectiveProviders(f: Filters): { providerIds: number[]; accessTypes: AccessType[] } {
  if (f.soNossos) return { providerIds: f.houseProviderIds, accessTypes: ['flatrate'] };
  return { providerIds: f.providerIds, accessTypes: f.accessTypes.length ? f.accessTypes : ACCESS_TYPES };
}

const RECENT_MAX_VOTES = 100;

/** Últimos 365 dias, em datas UTC (AAAA-MM-DD). */
export function recentRange(now: Date): { from: string; to: string } {
  const day = (d: Date) => d.toISOString().slice(0, 10);
  const from = new Date(now);
  from.setUTCDate(from.getUTCDate() - 365);
  return { from: day(from), to: day(now) };
}

export function buildDiscoverParams(
  f: Filters,
  page: number,
  opts?: { recent?: { from: string; to: string } },
): URLSearchParams {
  const { providerIds, accessTypes } = effectiveProviders(f);
  const p = new URLSearchParams({
    watch_region: 'BR',
    language: 'pt-BR',
    sort_by: 'vote_average.desc',
    include_adult: 'false',
    'vote_count.gte': String(opts?.recent ? Math.min(f.minVotes, RECENT_MAX_VOTES) : f.minVotes),
    'vote_average.gte': String(f.minRating),
    with_watch_monetization_types: accessTypes.join('|'),
    page: String(page),
  });
  if (providerIds.length) p.set('with_watch_providers', providerIds.join('|'));
  if (f.genreIds.length) p.set('with_genres', f.genreIds.join(','));
  if (opts?.recent) {
    p.set('primary_release_date.gte', opts.recent.from);
    p.set('primary_release_date.lte', opts.recent.to);
  }
  return p;
}

import { DEFAULT_FILTERS, FAMILY_AGE_LIMIT } from '../shared/config';
import { filtersToQuery, parseFilters } from '../shared/filters';
import type { Filters } from '../shared/types';

const KEY = 'catalogo-filmes:settings';

/** Lê a configuração do aparelho; qualquer problema volta aos padrões. */
export function loadSettings(): Filters {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_FILTERS;
    const merged = { ...DEFAULT_FILTERS, ...JSON.parse(raw) } as Filters;
    // Reaproveita a validação do servidor fazendo ida e volta pela query.
    const parsed = parseFilters(filtersToQuery(merged));
    return parsed.ok ? { ...parsed.filters, familyAgeLimit: FAMILY_AGE_LIMIT } : DEFAULT_FILTERS;
  } catch {
    return DEFAULT_FILTERS;
  }
}

export function saveSettings(f: Filters): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(f));
  } catch {
    /* sem armazenamento: segue com o estado em memória */
  }
}

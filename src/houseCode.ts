const KEY = 'catalogo-filmes:house-code';

export function loadHouseCode(): string | null {
  try {
    return localStorage.getItem(KEY) || null;
  } catch {
    return null;
  }
}

export function saveHouseCode(code: string): void {
  const trimmed = code.trim();
  if (!trimmed) return;
  try {
    localStorage.setItem(KEY, trimmed);
  } catch {
    /* sem armazenamento: o código vale só nesta sessão */
  }
}

export function clearHouseCode(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nada a limpar */
  }
}

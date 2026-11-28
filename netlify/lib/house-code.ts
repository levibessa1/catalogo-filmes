import { createHash, timingSafeEqual } from 'node:crypto';

const sha256 = (s: string) => createHash('sha256').update(s).digest();

export function houseCodeConfigured(): boolean {
  return Boolean(process.env.HOUSE_CODE);
}

/** 'missing' = o servidor não tem HOUSE_CODE; 'wrong' = cabeçalho ausente ou diferente. */
export function checkHouseCode(req: Request): 'ok' | 'missing' | 'wrong' {
  const expected = process.env.HOUSE_CODE;
  if (!expected) return 'missing';
  const received = req.headers.get('X-House-Code') ?? '';
  // Compara os hashes: mesmo tamanho sempre, e tempo constante.
  return timingSafeEqual(sha256(expected), sha256(received)) ? 'ok' : 'wrong';
}

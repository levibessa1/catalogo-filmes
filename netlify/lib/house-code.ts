import { sameSecret } from './secrets';

export function houseCodeConfigured(): boolean {
  return Boolean(process.env.HOUSE_CODE);
}

/** 'missing' = o servidor não tem HOUSE_CODE; 'wrong' = cabeçalho ausente ou diferente. */
export function checkHouseCode(req: Request): 'ok' | 'missing' | 'wrong' {
  const expected = process.env.HOUSE_CODE;
  if (!expected) return 'missing';
  const received = req.headers.get('X-House-Code') ?? '';
  return sameSecret(expected, received) ? 'ok' : 'wrong';
}

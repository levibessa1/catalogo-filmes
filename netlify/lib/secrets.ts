import { createHash, timingSafeEqual } from 'node:crypto';

const sha256 = (s: string) => createHash('sha256').update(s).digest();

/** Compara os hashes: mesmo tamanho sempre, e tempo constante. */
export const sameSecret = (expected: string, received: string): boolean =>
  timingSafeEqual(sha256(expected), sha256(received));

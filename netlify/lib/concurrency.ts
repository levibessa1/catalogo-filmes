/** Executa `fn` sobre os itens com no máximo `limit` chamadas simultâneas, preservando a ordem. */
export async function settleWithLimit<I, O>(items: I[], limit: number, fn: (item: I) => Promise<O>): Promise<PromiseSettledResult<O>[]> {
  const out: PromiseSettledResult<O>[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      try { out[i] = { status: 'fulfilled', value: await fn(items[i]) }; }
      catch (reason) { out[i] = { status: 'rejected', reason }; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

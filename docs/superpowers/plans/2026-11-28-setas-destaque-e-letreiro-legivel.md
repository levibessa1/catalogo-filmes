# Setas no destaque e letreiro legível — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O destaque passa a usar os "mais bem avaliados do ano", com setas para navegar entre eles nos dois perfis, e a frase do letreiro fica legível.

**Architecture:**
- **Servidor:** o `recent=1` vira uma opção de `buildDiscoverParams` e é lido no handler do discover.
- **Navegador:** `fetchHeroList(filters)` busca a lista do ano. O `App` guarda essa lista e o índice atual, e cai para a fileira "top" quando a lista do ano vier vazia ou falhar.
- **Hero:** recebe `onPrev`/`onNext` e `canNavigate`.

**Tech Stack:** React 18 + TypeScript, Vite, Vitest + Testing Library, Netlify Functions.

**Spec:** `docs/superpowers/specs/2026-11-28-setas-destaque-e-letreiro-legivel-design.md`

## Global Constraints

- **`recent=1` no `/api/discover`:**
  - `primary_release_date.gte` = hoje − 365 dias e `primary_release_date.lte` = hoje, no formato `AAAA-MM-DD`, em UTC.
  - `vote_count.gte` = `Math.min(f.minVotes, 100)`.
  - Sem `recent`, os parâmetros ficam idênticos aos de hoje.
  - `recent` com qualquer valor diferente de `1` ou `0` → 400.
- **Lista do destaque:** a lista do ano, página 1. Se vier vazia ou falhar, usa os filmes da fileira `top`.
- **Filme inicial:** sorteado entre os 10 primeiros da lista. "Outra sugestão" sorteia dentro da mesma lista.
- **Setas:**
  - `aria-label` "Destaque anterior" e "Próximo destaque", com navegação circular.
  - Escondidas quando a lista tem menos de 2 filmes.
  - Brancas e translúcidas: o ícone em `rgba(255,255,255,.55)` sobre um círculo `rgba(0,0,0,.28)`. No hover e no foco, o ícone vai a `.9`.
  - Área de toque mínima de 44px e nenhuma animação própria.
  - Valem nos dois perfis. Ficam sobre as laterais do telão no Casal e dentro do palco no Família, sem cobrir cortinas nem título.
- **Letreiro:** fonte Oswald 500 no lugar da Stint Ultra Condensed. Frase com ~1,15rem no celular e ~1,35rem a partir de 900px, autor em peso 500. No máximo 2 linhas em 320px.
- Trocar o filme pelas setas passa pelo aquecimento no Casal, que já acontece quando a imagem muda.

## Review Focus

1. A lista do ano vazia faz o destaque usar "Os mais bem avaliados" (teste na Task 1).
2. A lista do ano com erro tem o mesmo efeito do item 1 (teste na Task 1).
3. Trocar os filtros recarrega a lista do destaque e volta ao início (teste na Task 1).
4. Navegar a partir do último filme volta ao primeiro (teste na Task 1).
5. A frase mais longa do letreiro cabe em 2 linhas em 320px (conferência visual na Task 2).

---

### Task 1: Lista do ano no servidor e setas no destaque

**Files:**
- Modify: `shared/filters.ts`, `shared/filters.test.ts`, `netlify/functions/discover.mts`, `netlify/tests/discover.test.ts`, `src/api.ts`, `src/App.tsx`, `src/components/Hero.tsx`, `src/components/Icons.tsx` (se precisar de `IconChevronLeft`/`IconChevronRight`), `src/App.test.tsx`

**Interfaces:**
- Produces:
  - `buildDiscoverParams(f: Filters, page: number, opts?: { recent?: { from: string; to: string } }): URLSearchParams`
  - `export function recentRange(now: Date): { from: string; to: string }` em `shared/filters.ts`.
  - `fetchHeroList(f: Filters): Promise<DiscoverResponse>` em `src/api.ts`. É `fetchDiscover` com `recent=1` e página 1.
  - Novas props do `Hero`: `onPrev: () => void`, `onNext: () => void`, `canNavigate: boolean`. As setas renderizam `<button className="hero-arrow prev|next">` com os `aria-label` da seção de constraints.

- [ ] **Step 1: Testes que falham**

`shared/filters.test.ts`:
```ts
test('recentRange: últimos 365 dias em UTC', () =>
  expect(recentRange(new Date('2026-11-28T12:00:00Z'))).toEqual({ from: '2025-11-28', to: '2026-11-28' }));
test('buildDiscoverParams com recent usa as datas e no máximo 100 votos', () => {
  const p = buildDiscoverParams({ ...DEFAULT_FILTERS, minVotes: 500 }, 1, { recent: { from: '2025-11-28', to: '2026-11-28' } });
  expect(p.get('primary_release_date.gte')).toBe('2025-11-28');
  expect(p.get('primary_release_date.lte')).toBe('2026-11-28');
  expect(p.get('vote_count.gte')).toBe('100');
});
test('buildDiscoverParams sem recent não muda', () => {
  const p = buildDiscoverParams(DEFAULT_FILTERS, 1);
  expect(p.has('primary_release_date.gte')).toBe(false);
  expect(p.get('vote_count.gte')).toBe(String(DEFAULT_FILTERS.minVotes));
});
```
`netlify/tests/discover.test.ts`:
```ts
test('recent=1 manda as datas ao TMDB', async () => {
  const calls = mockTmdb({ 1: { ids: [1], total_pages: 1 } }, { 1: [8] });
  await handler(req('recent=1'));
  expect(discoverCalls(calls)[0].url.searchParams.has('primary_release_date.gte')).toBe(true);
});
test('recent inválido → 400', async () => {
  mockTmdb({}, {});
  expect((await handler(req('recent=talvez'))).status).toBe(400);
});
```
`src/App.test.tsx`: o mock de `fetch` passa a responder às chamadas com `recent=1` a partir de uma variável `recentList` (padrão `[]`, para que os testes existentes continuem usando "top"). Testes novos:
```ts
test('destaque usa os do ano e as setas navegam em círculo', async () => {
  recentList = [card({ id: 51, title: 'Ano Um' }), card({ id: 52, title: 'Ano Dois' })];
  vi.spyOn(Math, 'random').mockReturnValue(0); // começa no primeiro
  await enter('Casal');
  const hero = await screen.findByRole('region', { name: 'Destaque' });
  await within(hero).findByRole('heading', { name: 'Ano Um' });
  fireEvent.click(within(hero).getByRole('button', { name: 'Próximo destaque' }));
  await within(hero).findByRole('heading', { name: 'Ano Dois' });
  fireEvent.click(within(hero).getByRole('button', { name: 'Próximo destaque' }));
  await within(hero).findByRole('heading', { name: 'Ano Um' });
  fireEvent.click(within(hero).getByRole('button', { name: 'Destaque anterior' }));
  await within(hero).findByRole('heading', { name: 'Ano Dois' });
});
test('lista do ano vazia: destaque usa os mais bem avaliados', async () => {
  recentList = [];
  await enter('Família');
  const hero = await screen.findByRole('region', { name: 'Destaque' });
  await within(hero).findByRole('heading', { name: /Divertida Mente 2|Paddington 2/ });
});
test('lista do ano com erro: destaque usa os mais bem avaliados', async () => {
  recentStatus = 502;
  await enter('Família');
  const hero = await screen.findByRole('region', { name: 'Destaque' });
  await within(hero).findByRole('heading', { name: /Divertida Mente 2|Paddington 2/ });
});
test('com 1 filme não há setas', async () => {
  recentList = [card({ id: 51, title: 'Ano Um' })];
  byGenre[''] = { results: [card({ id: 51, title: 'Ano Um' })] };
  await enter('Família');
  const hero = await screen.findByRole('region', { name: 'Destaque' });
  await within(hero).findByRole('heading', { name: 'Ano Um' });
  expect(within(hero).queryByRole('button', { name: 'Próximo destaque' })).not.toBeInTheDocument();
});
test('trocar filtros recarrega a lista do destaque', async () => {
  recentList = [card({ id: 51, title: 'Ano Um' }), card({ id: 52, title: 'Ano Dois' })];
  await enter('Casal');
  await screen.findByRole('heading', { name: /Ano Um|Ano Dois/ });
  const before = recentUrls.length;
  fireEvent.click(screen.getByRole('button', { name: /Só os nossos/ }));
  await waitFor(() => expect(recentUrls.length).toBe(before + 1));
  expect(recentUrls.at(-1)?.searchParams.get('soNossos')).toBe('0');
});
```
(`recentStatus` vale `200` por padrão. `recentUrls` registra as URLs das chamadas com `recent=1`. Reinicie as três no `beforeEach`.)

Os testes existentes que dependem do destaque vir de "top" continuam valendo, porque `recentList` começa vazia. Ajuste os que contam chamadas de `discoverUrls`, para que as chamadas `recent=1` não entrem nessa contagem (por exemplo, separando-as em `recentUrls`).

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run shared/filters.test.ts netlify/tests/discover.test.ts src/App.test.tsx`
Expected: FAIL nos testes novos

- [ ] **Step 3: Implementar**

- **Servidor:** `discover.mts` lê `recent` (`'1'`, `'0'` ou ausente) e passa `{ recent: recentRange(new Date()) }`.
- **App:**
  - guarda `heroList` (o resultado de `fetchHeroList` ou, no plano B, os filmes de `loaded.top`) e `heroIndex`;
  - recarrega a lista a cada mudança de `generation`;
  - sorteia o índice inicial entre os 10 primeiros;
  - "Outra sugestão" passa a sortear dentro de `heroList`;
  - as setas fazem `(i ± 1 + n) % n`;
  - `canNavigate` é `heroList.length >= 2`.
- **Detalhe do filme:** continua sendo buscado pelo id do filme do destaque.

- [ ] **Step 4: Rodar tudo**

Run: `npm test && npx tsc --noEmit`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add -A shared netlify src
git commit -m "feat: destaque com os mais bem avaliados do ano e setas para navegar"
```

---

### Task 2: Visual das setas e letreiro legível

**Files:**
- Modify: `src/styles.css`, `index.html`

**Interfaces:**
- Consumes: os botões `.hero-arrow.prev` e `.hero-arrow.next` da Task 1, dentro do `.hero` (os dois perfis).

- [ ] **Step 1: CSS das setas**

As setas ficam posicionadas no meio vertical da área da imagem: o telão no Casal e o palco no Família. Use os valores da seção de constraints, com foco visível em latão. No Família, elas ficam por dentro das cortinas (offset maior que `min(7%, 32px) + 7px`).

- [ ] **Step 2: Fonte do letreiro**

Em `index.html`, troque `family=Stint+Ultra+Condensed` por `family=Oswald:wght@500`. No CSS, aplique Oswald 500 na frase e no autor, com os tamanhos da seção de constraints.

- [ ] **Step 3: Build, testes e conferência visual**

Run: `npm run build && npm test`
Expected: PASS

Conferir com Chrome headless, a API simulada e imagens reais, salvando as capturas em `/private/tmp/claude-501/-Users-levi-Documents-Curso-ClaudeCode/d2b7635e-0de4-4d38-9696-4c2bd6490e3e/scratchpad/` (sem commitar o mock):

| Arquivo | Tela | O que conferir |
|---|---|---|
| `s-casal-1280.png` | Casal, 1280px | setas visíveis e discretas sobre o telão |
| `s-casal-375.png` | Casal, 375px | setas |
| `s-familia-375.png` | Família, 375px | setas dentro do palco, sem cobrir o título |
| `s-marquee-320.png` | letreiro, 320px | frase do Scorsese em ≤ 2 linhas e legível |

- [ ] **Step 4: Commit**

```bash
git add src/styles.css index.html
git commit -m "style: setas translúcidas no destaque e letreiro em Oswald mais legível"
```

# Layout estilo streaming — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar a lista vertical por tela de perfis + destaque (hero) + fileiras horizontais por gênero, visual escuro com vermelho.

**Architecture:** Servidor só ganha `backdropPath`. Cliente: `shared/rows.ts` define as fileiras por perfil; cada `<Row>` chama `fetchDiscover({...filters, genreIds}, page)` sozinho (carregamento preguiçoso com `IntersectionObserver`) e reporta os filmes carregados ao `App`, que alimenta o hero e o 🎲.

**Tech Stack:** o existente (React 19, Vite, Vitest, Testing Library).

**Spec:** `docs/superpowers/specs/2026-11-27-layout-estilo-streaming-design.md` (+ spec base `2026-11-26-catalogo-filmes-design.md`).

## Global Constraints

- Sem logo/nome/fonte da Netflix; nome do app "🍿 Filmes".
- Cores: fundo `#141414`, destaque `#E50914`.
- Fileiras Família: Os mais bem avaliados (sem gênero), Animação 16, Família 10751, Aventura 12, Comédia 35, Fantasia 14. Casal: Os mais bem avaliados, Comédia 35, Romance 10749, Drama 18, Suspense 53, Ação 28, Crime 80, Ficção científica 878.
- Carregam já: as 3 primeiras fileiras; demais via `IntersectionObserver` com `rootMargin: '300px'` (sem `IntersectionObserver` no ambiente ⇒ carrega já).
- Imagens: backdrop `w1280` (hero) / `w780` (modal); pôster `w342`.
- Regras de dados (Família, Só os nossos, classificação) inalteradas.

## Review Focus

1. **Fileira com erro de API** → a fileira some (não derruba a tela). Teste na Task 3.
2. **Filme sem `backdropPath`** → hero usa o pôster como fundo. Teste na Task 3.
3. **Trocar "Só os nossos"/filtros com fileiras já carregadas** → todas recarregam (respostas antigas ignoradas). Teste na Task 3.
4. **Nenhuma fileira com filmes** → mensagem "Nenhum filme com esses filtros…" e 🎲 desabilitado. Teste na Task 3.
5. **Hero antes de qualquer fileira carregar** → placeholder, sem quebrar. Coberto pelo render inicial na Task 3.

---

### Task 1: `backdropPath` no servidor

**Files:** Modify `shared/types.ts`, `netlify/lib/enrich.ts`; Test `netlify/lib/enrich.test.ts`

**Interfaces:** Produces `MovieCard.backdropPath: string | null`; `TmdbMovieDetails.backdrop_path?: string | null`.

- [ ] Teste: `toMovieCard(details({ backdrop_path: '/b.jpg' }))` ⇒ `backdropPath: '/b.jpg'`; ausente ⇒ `null`. Rodar → FAIL.
- [ ] Implementar; ajustar fixtures de `src/App.test.tsx` (campo novo). `npx vitest run` + `npx tsc --noEmit` → PASS.
- [ ] Commit `feat: backdropPath nos filmes`.

### Task 2: Definição das fileiras

**Files:** Create `shared/rows.ts`; Test `shared/rows.test.ts`

**Interfaces:** Produces `interface RowDef { key: string; title: string; genreId: number | null }`, `rowsFor(mode: Mode): RowDef[]`.

- [ ] Teste: `rowsFor('familia').map(r => r.genreId)` = `[null, 16, 10751, 12, 35, 14]`; `rowsFor('casal')` = `[null, 35, 10749, 18, 53, 28, 80, 878]`; primeira `title` = `'Os mais bem avaliados'`; `key` únicos. FAIL → implementar → PASS.
- [ ] Commit `feat: fileiras por perfil`.

### Task 3: Interface estilo streaming

**Files:**
- Create: `src/components/ProfileGate.tsx`, `src/components/Header.tsx`, `src/components/Hero.tsx`, `src/components/Row.tsx`, `src/components/PosterCard.tsx`, `src/components/FiltersPanel.tsx`
- Modify: `src/App.tsx`, `src/components/MovieDetailSheet.tsx` (backdrop), `src/styles.css` (reescrita)
- Delete: `src/components/FilterBar.tsx`, `src/components/MovieList.tsx`, `src/components/MovieCardView.tsx` (o `Providers` vai para `src/components/Providers.tsx`), `src/components/RandomPick.tsx`
- Test: `src/App.test.tsx` (reescrito)

**Interfaces:**
- `Row` props: `{ def: RowDef; filters: Filters; eager: boolean; onLoaded(key: string, movies: MovieCard[]): void; onOpen(c: MovieCard): void }`. Sem filmes após carregar, ou erro ⇒ `return null` e `onLoaded(key, [])`. Cartão final "Ver mais" quando `nextPage !== null`.
- `Hero` props: `{ movie: MovieCard | null; onOpen; onShuffle; shuffleDisabled: boolean }`. Fundo: backdrop `w1280`, senão pôster `w342`.
- `ProfileGate` props: `{ onChoose(mode: Mode): void }` — botões "Família" e "Casal", título "Quem vai assistir?".
- `App`: estado `profileChosen` (começa `false` a cada abertura), `loaded: Record<string, MovieCard[]>`; hero inicial = sorteio entre os 10 primeiros de `rows[0]`; 🎲 = `pickRandom` de todos os carregados (dedup por id). Trocar filtros/perfil ⇒ zera `loaded` e remonta fileiras (`key` = `filtersToQuery(filters)`).

- [ ] **Testes** (`src/App.test.tsx`, fetch mockado que responde por `genres`):
  - abre em "Quem vai assistir?"; clicar "Família" mostra fileiras "Os mais bem avaliados", "Animação" e chamadas com `genres=16` e `mode=familia`.
  - clicar "Casal" (via seletor de perfil no cabeçalho) refaz com `mode=casal` e mostra "Romance".
  - hero mostra título de um filme de "Os mais bem avaliados" e botão "Mais informações"; filme sem `backdropPath` usa o pôster (`style` contém `w342`).
  - fileira cuja chamada dá 502 não aparece; as outras sim.
  - todas vazias ⇒ "Nenhum filme com esses filtros" e "🎲 Sorteia" desabilitado.
  - "Ver mais" com `nextPage: 2` chama `page=2` só naquela fileira.
  - desligar "Só os nossos" recarrega fileiras com `soNossos=0` e mostra "🏠" no pôster de `isHouse`.
  - rodapé com "Dados: TMDB · Disponibilidade: JustWatch".
- [ ] Rodar → FAIL.
- [ ] Implementar componentes e CSS (mobile-first; fileiras com `overflow-x: auto; scroll-snap-type: x mandatory`; setas só em `@media (hover: hover)`; cabeçalho fixo que ganha fundo ao rolar).
- [ ] `npx vitest run`, `npx tsc --noEmit`, `npm run build` → PASS.
- [ ] Conferência visual com dados reais (servidor local) e captura de tela.
- [ ] Commit `feat: layout estilo streaming`.

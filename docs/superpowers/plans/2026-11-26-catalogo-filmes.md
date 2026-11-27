# Catálogo de Filmes para Casa — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Web app (PWA) que lista filmes disponíveis no Brasil por assinatura/aluguel/compra via TMDB, com modos Família/Casal, filtro "Só os nossos" (Netflix + Prime Video) e sorteio.

**Architecture:** Front-end React + Vite (TypeScript) chama apenas `/api/*`. Netlify Functions (v2) guardam o token do TMDB, montam a consulta `/discover/movie`, enriquecem cada resultado com `/movie/{id}?append_to_response=release_dates,watch/providers`, aplicam as regras (classificação BR→US, confirmação "Só os nossos") e devolvem JSON enxuto. Lógica pura (regras, parâmetros, validação) fica em `shared/`, testada com Vitest.

**Tech Stack:** Node 20+, TypeScript, React 18, Vite 5, Vitest, @testing-library/react + jsdom, Netlify Functions v2 (`@netlify/functions` para tipos), `netlify-cli` (dev local), `vite-plugin-pwa`.

**Spec:** `docs/superpowers/specs/2026-11-26-catalogo-filmes-design.md` (relativo à raiz `catalogo-filmes/`).

## Global Constraints

- Raiz do projeto: `/Users/levi/Documents/Curso_ClaudeCode/catalogo-filmes/`. Todos os caminhos abaixo são relativos a ela.
- Token do TMDB (API v3, "API Read Access Token", Bearer) **somente** em `process.env.TMDB_TOKEN` no servidor. Nunca em código de `src/`, nunca em `VITE_*`. `.env` no `.gitignore`.
- Parâmetros fixos em toda chamada ao TMDB: `watch_region=BR`, `language=pt-BR`.
- `sort_by=vote_average.desc`; padrões: `vote_count.gte=500`, `vote_average.gte=6.5`.
- Tipos de acesso: `flatrate` (Assinatura), `rent` (Aluguel), `buy` (Compra). `free`/`ads` fora.
- Serviços da casa (padrão): IDs `8` (Netflix), `1796` (Netflix Standard with Ads), `119` (Amazon Prime Video). Conferir em `/watch/providers/movie?watch_region=BR` na Task 1.
- "Só os nossos" ligado por padrão; quando ligado força `with_watch_providers=8|1796|119` (ou os da config) e `with_watch_monetization_types=flatrate`, ignorando seleção de serviços/tipos.
- Escala BR: `L, 10, 12, 14, 16, 18`. Mapeamento US→BR: `G→L, PG→10, PG-13→14, R→16, NC-17→18`. Sem BR nem US válidos ⇒ filme escondido no modo Família. Limite padrão Família: `12`.
- Página de resultados: até 20 filmes válidos; varre no máximo 5 páginas do discover por requisição.
- Rodapé obrigatório: "Dados: TMDB · Disponibilidade: JustWatch" (com link para themoviedb.org e justwatch.com).
- Textos da interface em português do Brasil. Tema escuro.
- `localStorage` sempre dentro de try/catch; app funciona sem ele.

## Review Focus

1. **"Só os nossos" ligado com filme cujo `BR.flatrate` não tem serviço da casa** (discover deixa passar) → filme descartado. Teste na Task 4.
2. **Filme sem nenhum provider BR nos detalhes** (dado do discover desatualizado) → descartado em qualquer modo. Teste na Task 4.
3. **Usuário desmarca todos os tipos de acesso** → tratar como todos (`flatrate|rent|buy`), não como lista vazia. Teste na Task 2.
4. **`localStorage` indisponível ou com JSON corrompido** → app abre com padrões, sem tela branca. Teste na Task 6.
5. **Sorteio com 0 resultados / 1 resultado** → botão desabilitado com 0; com 1, "sortear de novo" devolve o mesmo sem travar. Teste na Task 6.

---

### Task 1: Esqueleto do projeto + tipos e configuração compartilhados

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `netlify.toml`, `.gitignore`, `.env.example`, `index.html`, `src/main.tsx`, `src/App.tsx` (placeholder), `shared/types.ts`, `shared/config.ts`
- Test: `shared/config.test.ts`

**Interfaces:**
- Produces (`shared/types.ts`):
  ```ts
  export type AccessType = 'flatrate' | 'rent' | 'buy';
  export type Mode = 'familia' | 'casal';
  export type BrRating = 'L' | '10' | '12' | '14' | '16' | '18';
  export interface Filters {
    mode: Mode; soNossos: boolean; houseProviderIds: number[];
    providerIds: number[]; accessTypes: AccessType[]; genreIds: number[];
    minRating: number; minVotes: number; familyAgeLimit: BrRating;
  }
  export interface ProviderRef { id: number; name: string; logoPath: string | null }
  export interface MovieCard {
    id: number; title: string; year: number | null; posterPath: string | null;
    voteAverage: number; runtime: number | null;
    rating: { value: BrRating; source: 'BR' | 'US'; original?: string } | null;
    providers: Record<AccessType, ProviderRef[]>; isHouse: boolean;
  }
  export interface DiscoverResponse { results: MovieCard[]; nextPage: number | null }
  export interface MovieDetail extends MovieCard {
    overview: string; genres: string[]; trailerUrl: string | null;
    tmdbUrl: string; justWatchUrl: string | null;
  }
  export interface Meta { providers: ProviderRef[]; genres: { id: number; name: string }[] }
  ```
- Produces (`shared/config.ts`): `HOUSE_PROVIDER_IDS: number[]`, `DEFAULT_FILTERS: Filters`, `BR_SCALE: BrRating[]`, `PAGE_SIZE = 20`, `MAX_DISCOVER_PAGES = 5`.

- [ ] **Step 1:** `git init`; criar projeto Vite React-TS manualmente (sem template interativo); instalar dependências do Tech Stack; scripts `dev` (`netlify dev`), `build` (`vite build`), `test` (`vitest run`). `netlify.toml`: `build.command="npm run build"`, `publish="dist"`, `functions="netlify/functions"`. `.gitignore`: `node_modules`, `dist`, `.env`, `.netlify`. `.env.example`: `TMDB_TOKEN=`.
- [ ] **Step 2:** Conferir IDs dos providers: `curl -s -H "Authorization: Bearer $TMDB_TOKEN" "https://api.themoviedb.org/3/watch/providers/movie?watch_region=BR&language=pt-BR"` e localizar Netflix, Netflix Standard with Ads, Amazon Prime Video, YouTube. Se diferirem de 8/1796/119, usar os reais (e anotar no commit). Se o usuário ainda não tiver token, seguir com os de referência e marcar para checar na Task 7.
- [ ] **Step 3: Teste** `shared/config.test.ts`:
  ```ts
  test('DEFAULT_FILTERS bate com o spec', () => {
    expect(DEFAULT_FILTERS).toMatchObject({ mode: 'familia', soNossos: true,
      houseProviderIds: HOUSE_PROVIDER_IDS, providerIds: [],
      accessTypes: ['flatrate','rent','buy'], genreIds: [],
      minRating: 6.5, minVotes: 500, familyAgeLimit: '12' });
    expect(BR_SCALE).toEqual(['L','10','12','14','16','18']);
  });
  ```
- [ ] **Step 4:** `npm test` → FAIL; implementar `shared/types.ts` e `shared/config.ts`; `npm test` → PASS; `npm run build` → sucesso.
- [ ] **Step 5: Commit** `chore: esqueleto do projeto e config compartilhada`.

---

### Task 2: Validação de filtros e montagem da consulta discover

**Files:**
- Create: `shared/filters.ts`
- Test: `shared/filters.test.ts`

**Interfaces:**
- Consumes: `Filters`, `DEFAULT_FILTERS`, `BR_SCALE` (Task 1).
- Produces:
  - `filtersToQuery(f: Filters): URLSearchParams` — serializa para a URL do `/api/discover` (cliente). Chaves: `mode, soNossos(1|0), house, providers, access, genres, minRating, minVotes, ageLimit` (listas separadas por vírgula).
  - `parseFilters(q: URLSearchParams): { ok: true; filters: Filters } | { ok: false; error: string }` — inverso, com validação; campo ausente ⇒ padrão.
  - `buildDiscoverParams(f: Filters, page: number): URLSearchParams` — parâmetros para TMDB `/discover/movie`.

- [ ] **Step 1: Testes** (`shared/filters.test.ts`):
  - `roundtrip`: `parseFilters(filtersToQuery(DEFAULT_FILTERS))` ⇒ `{ ok: true, filters: DEFAULT_FILTERS }`.
  - `parseFilters(new URLSearchParams())` ⇒ `DEFAULT_FILTERS`.
  - `access=` (vazio) ⇒ `accessTypes` = `['flatrate','rent','buy']` (Review Focus 3).
  - Rejeita (`ok:false`): `mode=x`, `access=free`, `ageLimit=13`, `minRating=11`, `minRating=-1`, `minVotes=-5`, `providers=abc`, `genres=1.5`, mais de 30 IDs em `providers`.
  - `buildDiscoverParams` com `soNossos:true, providerIds:[337], accessTypes:['rent']` ⇒ `with_watch_providers='8|1796|119'`, `with_watch_monetization_types='flatrate'`.
  - Com `soNossos:false, providerIds:[]` ⇒ **sem** `with_watch_providers`; `with_watch_monetization_types='flatrate|rent|buy'`.
  - Com `soNossos:false, providerIds:[192,8]` ⇒ `with_watch_providers='192|8'`.
  - Sempre: `watch_region='BR'`, `language='pt-BR'`, `sort_by='vote_average.desc'`, `vote_count.gte='500'`, `vote_average.gte='6.5'`, `page` = valor passado, `include_adult='false'`.
  - `genreIds:[16,10751]` ⇒ `with_genres='16,10751'` (E lógico, vírgula); vazio ⇒ ausente.
  - Nenhum parâmetro `certification*` em nenhum modo.
- [ ] **Step 2:** `npx vitest run shared/filters.test.ts` → FAIL.
- [ ] **Step 3:** Implementar as três funções em `shared/filters.ts`. IDs de provider/gênero: inteiros positivos (decisão do plano: não validar contra a lista do TMDB — uso doméstico; um ID inexistente só traz zero resultados).
- [ ] **Step 4:** Rodar → PASS.
- [ ] **Step 5: Commit** `feat: validação de filtros e parâmetros do discover`.

---

### Task 3: Regra de classificação indicativa (BR → US → esconder)

**Files:**
- Create: `shared/rating.ts`
- Test: `shared/rating.test.ts`

**Interfaces:**
- Consumes: `BrRating`, `BR_SCALE`.
- Produces:
  - `type ReleaseDates = { results: { iso_3166_1: string; release_dates: { certification: string }[] }[] }` (formato do TMDB).
  - `resolveRating(rd: ReleaseDates | undefined): MovieCard['rating']` — `null` quando não há BR nem US válidos.
  - `isAllowed(rating: BrRating, limit: BrRating): boolean`.

- [ ] **Step 1: Testes:**
  - BR `'12'` presente ⇒ `{ value:'12', source:'BR' }`, mesmo que US seja `'R'`.
  - BR com certificação vazia `''` em todas as entradas + US `'PG-13'` ⇒ `{ value:'14', source:'US', original:'PG-13' }`.
  - Mapeamento completo: `G→L, PG→10, PG-13→14, R→16, NC-17→18`.
  - BR primeira entrada vazia, segunda `'L'` ⇒ `'L'` (usa a primeira não-vazia válida).
  - BR `'AL'` (equivalente a Livre, aparece em dados antigos) ⇒ `'L'`.
  - US `'NR'` e sem BR ⇒ `null`. Sem `release_dates` ⇒ `null`.
  - BR com valor fora da escala (ex. `'ER'`) e US `'PG'` ⇒ cai para US ⇒ `'10'`.
  - `isAllowed('12','12')` true; `isAllowed('14','12')` false; `isAllowed('L','10')` true.
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar em `shared/rating.ts` (comparação pela posição em `BR_SCALE`; `trim()` nas certificações).
- [ ] **Step 4:** Rodar → PASS.
- [ ] **Step 5: Commit** `feat: regra de classificação BR com fallback US`.

---

### Task 4: Cliente TMDB, enriquecimento e função `/api/discover`

**Files:**
- Create: `netlify/functions/lib/tmdb.ts`, `netlify/functions/lib/enrich.ts`, `netlify/functions/discover.mts`
- Test: `netlify/functions/lib/enrich.test.ts`, `netlify/functions/discover.test.ts`

**Interfaces:**
- Consumes: `parseFilters`, `buildDiscoverParams` (Task 2); `resolveRating`, `isAllowed` (Task 3); tipos (Task 1).
- Produces:
  - `tmdbGet<T>(path: string, params?: URLSearchParams): Promise<T>` — base `https://api.themoviedb.org/3`, header `Authorization: Bearer ${process.env.TMDB_TOKEN}`, sempre adiciona `language=pt-BR`; cache em memória por URL com TTL de 6 h (decisão do plano); lança `TmdbError(status)` em resposta não-OK e `Error('TMDB_TOKEN ausente')` sem token.
  - `toMovieCard(details: TmdbMovieDetails, houseIds: number[]): MovieCard` — `providers` de `details['watch/providers'].results.BR` (`flatrate/rent/buy`, ausentes ⇒ `[]`), `isHouse` = algum `flatrate` com id em `houseIds`, `year` de `release_date`, `runtime` 0/ausente ⇒ `null`.
  - `keepCard(card: MovieCard, f: Filters): boolean` — regras abaixo.
  - `GET /api/discover?<filtersToQuery>&page=N` ⇒ `DiscoverResponse` (`nextPage` = próxima página do discover a varrer, ou `null` se acabou). Erros: 400 `{error}` para filtros inválidos; 502 `{error:'Falha ao consultar o TMDB'}`; 500 `{error:'Servidor sem TMDB_TOKEN'}`.

Regras de `keepCard`:
1. Sem nenhum provider BR em `flatrate/rent/buy` ⇒ descarta (Review Focus 2).
2. Algum provider precisa estar num dos tipos efetivos (com `soNossos` ⇒ só `flatrate`) **e**, se houver filtro de serviços efetivo (casa ou `providerIds`), esse provider precisa estar nele. Ou seja: o par serviço+tipo é checado aqui (Review Focus 1).
3. Modo `familia`: `rating` não nulo e `isAllowed(rating.value, f.familyAgeLimit)`.

Algoritmo do handler: a partir de `page` (padrão 1), até `MAX_DISCOVER_PAGES` páginas: chamar discover, buscar detalhes de todos os resultados em paralelo (`/movie/{id}` com `append_to_response=release_dates,watch/providers`), converter, filtrar, acumular até `PAGE_SIZE`. `nextPage` = última página varrida + 1 se `< total_pages`, senão `null`. Se juntar mais de 20, corta em 20 e devolve `nextPage` = a própria página (aceita repetir alguns na próxima; o cliente deduplica por `id` — decisão do plano).

- [ ] **Step 1: Testes de `enrich.test.ts`** com fixtures inline de `TmdbMovieDetails`:
  - `toMovieCard` agrupa providers por tipo e calcula `isHouse` (flatrate Netflix ⇒ true; só `rent` na Netflix ⇒ false).
  - `keepCard` com `soNossos:true`: filme com `flatrate:[Disney 337]`, `rent:[Netflix 8]` ⇒ false; com `flatrate:[Prime 119]` ⇒ true.
  - `keepCard` com `soNossos:false, accessTypes:['rent'], providerIds:[192]`: `rent:[YouTube 192]` ⇒ true; `buy:[YouTube 192]` só ⇒ false.
  - Sem providers BR ⇒ false em qualquer filtro.
  - Família limite `12`: rating `{value:'14'}` ⇒ false; `null` ⇒ false; Casal com `null` ⇒ true.
- [ ] **Step 2: Testes de `discover.test.ts`** (mock de `globalThis.fetch` por URL; `process.env.TMDB_TOKEN='t'`):
  - Discover página 1 com 3 filmes onde 1 não passa ⇒ resposta com 2 cards, `nextPage` coerente com `total_pages`.
  - Header `Authorization: Bearer t` em todas as chamadas; nenhuma resposta contém o token.
  - Página 1 sem nenhum válido, página 2 com válidos ⇒ varre as duas.
  - Nunca mais que 5 chamadas de discover por requisição.
  - `mode=x` ⇒ 400; fetch do TMDB 500 ⇒ 502; sem `TMDB_TOKEN` ⇒ 500.
- [ ] **Step 3:** Rodar → FAIL.
- [ ] **Step 4:** Implementar `tmdb.ts`, `enrich.ts`, `discover.mts` (`export const config: Config = { path: '/api/discover' }`). Expor `clearCache()` em `tmdb.ts` para os testes.
- [ ] **Step 5:** Rodar → PASS.
- [ ] **Step 6:** Com token real em `.env`: `npx netlify dev` e `curl "http://localhost:8888/api/discover?mode=familia"` ⇒ JSON com até 20 filmes, todos com `providers.flatrate` contendo 8/1796/119 e `rating` ≤ 12.
- [ ] **Step 7: Commit** `feat: função /api/discover com enriquecimento e regras`.

---

### Task 5: Funções `/api/movie/:id` e `/api/meta`

**Files:**
- Create: `netlify/functions/movie.mts`, `netlify/functions/meta.mts`
- Test: `netlify/functions/movie.test.ts`, `netlify/functions/meta.test.ts`

**Interfaces:**
- Consumes: `tmdbGet`, `toMovieCard` (Task 4); `resolveRating`.
- Produces:
  - `GET /api/movie/:id?house=8,1796,119` ⇒ `MovieDetail`. Busca `/movie/{id}` com `append_to_response=release_dates,watch/providers,videos`. `trailerUrl`: primeiro vídeo `site==='YouTube'` e `type==='Trailer'` (preferir `iso_639_1==='pt'`, senão qualquer), como `https://www.youtube.com/watch?v=<key>`; nenhum ⇒ `null`. Como `language=pt-BR` pode excluir trailers em inglês, passar `include_video_language=pt,en,null`. `tmdbUrl` = `https://www.themoviedb.org/movie/<id>`; `justWatchUrl` = `watch/providers.results.BR.link` ou `null`. `id` não numérico ⇒ 400; TMDB 404 ⇒ 404.
  - `GET /api/meta` ⇒ `Meta`: providers de `/watch/providers/movie?watch_region=BR` (ordenados por `display_priority`) e gêneros de `/genre/movie/list`.

- [ ] **Step 1: Testes** (fetch mockado): trailer pt preferido a en; sem vídeos ⇒ `trailerUrl:null`; `justWatchUrl` vindo de `BR.link`; `id=abc` ⇒ 400; TMDB 404 ⇒ 404; `/api/meta` devolve `{providers:[{id,name,logoPath}], genres:[{id,name}]}` na ordem de `display_priority`.
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar (`config.path`: `'/api/movie/:id'` e `'/api/meta'`).
- [ ] **Step 4:** Rodar → PASS.
- [ ] **Step 5: Commit** `feat: funções de detalhe e metadados`.

---

### Task 6: Interface — lista, filtros, detalhes, sorteio, configurações

**Files:**
- Create: `src/api.ts`, `src/settings.ts`, `src/random.ts`, `src/components/FilterBar.tsx`, `src/components/MovieList.tsx`, `src/components/MovieCardView.tsx`, `src/components/MovieDetailSheet.tsx`, `src/components/RandomPick.tsx`, `src/components/SettingsPanel.tsx`, `src/components/Footer.tsx`, `src/styles.css`
- Modify: `src/App.tsx`
- Test: `src/settings.test.ts`, `src/random.test.ts`, `src/App.test.tsx`

**Interfaces:**
- Consumes: `/api/discover`, `/api/movie/:id`, `/api/meta`; `filtersToQuery` (Task 2); tipos.
- Produces:
  - `fetchDiscover(f: Filters, page: number): Promise<DiscoverResponse>`, `fetchMovie(id: number, houseIds: number[]): Promise<MovieDetail>`, `fetchMeta(): Promise<Meta>` — lançam `ApiError(message)` em não-OK.
  - `loadSettings(): Filters` (mescla salvo sobre `DEFAULT_FILTERS`; qualquer erro ⇒ `DEFAULT_FILTERS`), `saveSettings(f: Filters): void` (erro ignorado). Chave `catalogo-filmes:settings`.
  - `pickRandom<T>(items: T[], rng?: () => number): T | null`.
  - Imagens: `https://image.tmdb.org/t/p/w342<posterPath>` (lista), `w92` para logos.

Comportamento:
- Topo: alternância **Família / Casal**; toggle **"Só os nossos: Netflix · Prime Video"**; quando desligado aparecem seletor **Serviços** (multi, de `/api/meta`) e chips **Assinatura / Aluguel / Compra**; chips de gênero (opcional, recolhível); engrenagem abre Configurações.
- Mudar qualquer filtro ⇒ salva (`saveSettings`) e recarrega a partir da página 1.
- Card: pôster, título (ano), ★ nota (1 casa), duração `XhYY` (oculta se `null`), classificação (`"12"`; se `source==='US'`, `"14 · classif. EUA"`), logos por tipo ("Assinatura:", "Aluguel:", "Compra:"), selo **"🏠 temos"** quando `isHouse` e `soNossos` desligado.
- "Carregar mais" enquanto `nextPage !== null`; deduplicar por `id`.
- **"🎲 Sorteia um pra gente"**: `pickRandom` sobre os resultados carregados; mostra o sorteado em destaque com "sortear de novo"; desabilitado com 0 resultados.
- Tocar no card ⇒ `MovieDetailSheet` com sinopse, gêneros, classificação, link do trailer, links TMDB/JustWatch.
- Configurações: serviços da casa (multi, de `/api/meta`), limite Família (`L,10,12,14,16,18`), nota mínima, votos mínimos, botão "restaurar padrões".
- Erro de API ⇒ "Não deu para carregar os filmes." + botão **"Tentar de novo"**. Zero resultados ⇒ "Nenhum filme com esses filtros. Tente baixar a nota mínima ou tirar gêneros."
- `Footer`: "Dados: TMDB · Disponibilidade: JustWatch" com links.

- [ ] **Step 1: Testes unitários:**
  - `settings.test.ts`: `localStorage` com `'{quebrado'` ⇒ `loadSettings()` === `DEFAULT_FILTERS`; `localStorage.getItem` lançando ⇒ padrões; `saveSettings` com `setItem` lançando não lança (Review Focus 4); salvo parcial `{mode:'casal'}` ⇒ demais campos padrão.
  - `random.test.ts`: `pickRandom([])` ⇒ `null`; `pickRandom([a])` ⇒ `a` repetidamente; com `rng=()=>0.99` e 3 itens ⇒ o terceiro (Review Focus 5).
- [ ] **Step 2: Testes de interface** `App.test.tsx` (fetch mockado devolvendo 2 cards):
  - Renderiza títulos, "★ 7.6", "1h36", e o rodapé TMDB/JustWatch.
  - Clicar em "Casal" dispara nova chamada com `mode=casal`.
  - Desligar "Só os nossos" mostra chips Assinatura/Aluguel/Compra.
  - Card com `isHouse:true` mostra "temos" só com "Só os nossos" desligado.
  - Card com rating `source:'US'` mostra "classif. EUA".
  - Resposta vazia ⇒ mensagem de zero resultados e botão de sorteio desabilitado.
  - Fetch 502 ⇒ "Tentar de novo"; clicar refaz a chamada.
- [ ] **Step 3:** Rodar → FAIL.
- [ ] **Step 4:** Implementar módulos e componentes (CSS próprio, sem biblioteca de UI — decisão do plano; mobile-first, tema escuro, alvos de toque ≥ 44px).
- [ ] **Step 5:** Rodar → PASS. `npm run build` → sucesso.
- [ ] **Step 6:** `npx netlify dev`, abrir no celular (mesma rede, `http://<ip>:8888`) ou DevTools em 375px: conferir fluxo Família → sorteio → detalhes.
- [ ] **Step 7: Commit** `feat: interface do catálogo`.

---

### Task 7: PWA e publicação no Netlify

**Files:**
- Modify: `vite.config.ts`, `index.html`
- Create: `public/icon-192.png`, `public/icon-512.png`, `README.md`

**Interfaces:**
- Consumes: app completo.

- [ ] **Step 1:** Configurar `vite-plugin-pwa` (`registerType:'autoUpdate'`, manifest: `name:'Catálogo de Filmes'`, `short_name:'Filmes'`, `lang:'pt-BR'`, `display:'standalone'`, `theme_color`/`background_color` do tema escuro, ícones 192/512). Sem cache offline de `/api/*` (`navigateFallbackDenylist: [/^\/api\//]`).
- [ ] **Step 2:** `npm run build` ⇒ `dist/manifest.webmanifest` e `dist/sw.js` existem. `npm test` ⇒ tudo PASS.
- [ ] **Step 3:** `README.md`: como obter o token no TMDB (Settings → API → API Read Access Token), `.env`, `npm run dev`, deploy.
- [ ] **Step 4 (com o usuário):** criar site no Netlify ligado ao repositório (ou `npx netlify deploy --prod`), definir `TMDB_TOKEN` em Site settings → Environment variables. Conferir os IDs de providers (Task 1, Step 2) se ainda pendente.
- [ ] **Step 5:** Na URL publicada: `curl <url>/api/discover` ⇒ 200 com filmes; ver o código-fonte da página/JS e confirmar que o token não aparece (`grep` no `dist/`: `grep -r "$TMDB_TOKEN" dist/` ⇒ nada). No celular: "Adicionar à tela inicial" abre em modo app.
- [ ] **Step 6: Commit** `feat: PWA e instruções de deploy`.

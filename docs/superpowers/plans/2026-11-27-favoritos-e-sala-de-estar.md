# Favoritos da casa e visual "Sala de estar": plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Duas listas de favoritos da casa (Família e Casal), guardadas no Netlify Blobs, com uma tela própria, busca por nome e o app inteiro no visual "Sala de estar".

**Architecture:** Netlify Functions novas: `favorites.mts` (GET, PUT, DELETE) e `search.mts`. Elas usam um store abstrato, com Blobs em produção e memória nos testes, e uma verificação do código da casa. No cliente, o hook `useFavorites` concentra o estado: lista, IDs, atualização otimista e pedido de código. Ele é usado pela tela de Favoritos e pelo modal de detalhes. O visual muda só no CSS e em textos dos componentes atuais.

**Tech Stack:** React 18, TypeScript, Vite, Vitest e Testing Library, Netlify Functions, `@netlify/blobs@11.1.12`.

**Spec:** `docs/superpowers/specs/2026-11-27-favoritos-e-sala-de-estar-design.md`

## Global Constraints

- O token do TMDB e `HOUSE_CODE` ficam **só no servidor**. O código da casa nunca entra na URL nem nos filtros. Ele vai só no cabeçalho `X-House-Code`.
- Store do Blobs: nome `favoritos`, chave `<perfil>/<tmdbId>`, `consistency: 'strong'`.
- Registro guardado: `{ id, title, year, posterPath, backdropPath, rating, addedAt }`.
- Limite de **200** favoritos por perfil.
- Orçamento do `GET /api/favorites`: **6000 ms**. Paralelismo de chamadas ao TMDB: **8**.
- A busca exige `q` com 2 a 100 caracteres, depois de `trim`. Espera de 400 ms no cliente.
- Família: filme sem classificação ou acima de `ageLimit` não aparece na lista nem na busca, e o `PUT` responde `422`.
- Textos visíveis em português, exatamente como na spec. "Nenhum filme guardado ainda. Busque pelo nome ou toque em ♡ nos detalhes de um filme."
- Cores: `--bg #1b1714`, `--surface #221d19`, `--surface-2 #2a241f`, `--text #efe6da`, `--muted #a89a8a`, `--accent #d9895b`, `--on-accent #1b1714`, `--border rgba(239,230,218,.10)`, sálvia `#8d9b78`. Sem `#e50914`, sem preto puro e sem branco puro em áreas grandes.
- Fontes: Fraunces (400/600) nos títulos e Manrope (400/500/700) no texto.
- Créditos TMDB e JustWatch continuam no rodapé.

## Review Focus

1. **Dois celulares gravando ao mesmo tempo**, filmes diferentes no mesmo perfil: os dois devem ficar na lista. Teste na Task 2.
2. **Código digitado no celular com espaço no fim**, pelo teclado ou pelo preenchimento automático: deve funcionar. O cliente faz `trim` ao salvar. Teste na Task 4.
3. **Trocar de perfil enquanto a lista carrega:** a lista do perfil antigo não pode aparecer no novo. Teste na Task 5.
4. **Digitar rápido na busca** com respostas fora de ordem: só vale a resposta da última busca. Teste na Task 6.
5. **Mudar a idade máxima da Família em ⚙️:** a lista recarrega com o novo limite. Teste na Task 5.

---

## File Structure

| Arquivo | Responsabilidade |
|---|---|
| `shared/types.ts` (mod.) | `FavoriteCard`, `FavoritesResponse`, `SearchResponse` |
| `netlify/lib/favorites-store.ts` (novo) | `FavoriteRecord`, interface `FavoritesStore`, implementações em memória e Blobs, injeção para testes |
| `netlify/lib/house-code.ts` (novo) | verificação de `HOUSE_CODE` |
| `netlify/lib/concurrency.ts` (novo) | `settleWithLimit`, movido de `discover.mts` |
| `netlify/lib/enrich.ts` (mod.) | `fetchCard`, `allowedForMode` |
| `netlify/functions/favorites.mts` (novo) | GET, PUT e DELETE |
| `netlify/functions/search.mts` (novo) | busca por nome |
| `src/api.ts` (mod.) | clientes das rotas novas; `ApiError.status` |
| `src/houseCode.ts` (novo) | código no `localStorage` |
| `src/useFavorites.ts` (novo) | estado dos favoritos |
| `src/format.ts` (mod.) | `whereToWatch` |
| `src/greeting.ts` (novo) | saudação por horário |
| `src/components/BottomNav.tsx`, `FavoritesScreen.tsx`, `HouseCodeDialog.tsx` (novos) | interface |
| `src/components/MovieDetailSheet.tsx`, `SettingsPanel.tsx`, `Header.tsx`, `Hero.tsx`, `ProfileGate.tsx`, `src/App.tsx` (mod.) | integração e textos |
| `src/styles.css`, `index.html`, `vite.config.ts` (mod.) | visual |

---

### Task 1: Store de favoritos, código da casa e utilitários do servidor

**Files:**
- Create: `netlify/lib/favorites-store.ts`, `netlify/lib/house-code.ts`, `netlify/lib/concurrency.ts`
- Modify: `netlify/lib/enrich.ts`, `netlify/functions/discover.mts`, `shared/types.ts`, `package.json`, `.env.example`, `README.md`
- Test: `netlify/lib/favorites-store.test.ts`, `netlify/lib/house-code.test.ts`, `netlify/lib/enrich.test.ts` (acrescentar)

**Interfaces:**
- Produces:
  - `shared/types.ts`: `type FavoriteCard = MovieCard & { addedAt: string; stale?: boolean }`; `interface FavoritesResponse { results: FavoriteCard[]; writable: boolean }`; `interface SearchResponse { results: MovieCard[] }`.
  - `favorites-store.ts`: `interface FavoriteRecord { id: number; title: string; year: number | null; posterPath: string | null; backdropPath: string | null; rating: MovieRating | null; addedAt: string }`; `interface FavoritesStore { list(mode: Mode): Promise<FavoriteRecord[]>; get(mode: Mode, id: number): Promise<FavoriteRecord | null>; put(mode: Mode, rec: FavoriteRecord): Promise<void>; remove(mode: Mode, id: number): Promise<void> }`; `memoryStore(): FavoritesStore`; `getFavoritesStore(): FavoritesStore`; `setFavoritesStoreForTests(s: FavoritesStore | null): void`.
  - `house-code.ts`: `houseCodeConfigured(): boolean`; `checkHouseCode(req: Request): 'ok' | 'missing' | 'wrong'`. `'missing'` quer dizer que o **servidor** não tem `HOUSE_CODE`.
  - `concurrency.ts`: `settleWithLimit<I, O>(items: I[], limit: number, fn: (item: I) => Promise<O>): Promise<PromiseSettledResult<O>[]>`, igual ao atual.
  - `enrich.ts`: `fetchCard(id: number, houseIds: number[]): Promise<MovieCard>`, que chama `tmdbGet('/movie/{id}', append_to_response=release_dates,watch/providers)` e depois `toMovieCard`; `allowedForMode(rating: MovieRating | null, f: Filters): boolean`, que é `true` no Casal e `rating !== null && isAllowed(rating.value, f.familyAgeLimit)` na Família.

- [ ] **Step 1: Instalar a dependência**

Run: `npm install @netlify/blobs@11.1.12`
Expected: `package.json` lista `"@netlify/blobs": "^11.1.12"` em `dependencies`.

- [ ] **Step 2: Escrever os testes que falham**

`favorites-store.test.ts`, sobre `memoryStore()`:
- `put` seguido de `get('casal', 550)` devolve o registro; `get('familia', 550)` devolve `null`, porque os perfis são separados.
- `list('casal')` devolve só os registros do Casal.
- `remove` de um ID ausente não lança erro.
- `put` de 550 e de 551 com `Promise.all` → `list('casal')` tem os dois. É o caso de dois aparelhos gravando ao mesmo tempo, da Review Focus 1.

`house-code.test.ts`:
- Sem `process.env.HOUSE_CODE` → `houseCodeConfigured()` é `false` e `checkHouseCode(req)` é `'missing'`.
- Com `HOUSE_CODE='lareira42'`: cabeçalho `X-House-Code: lareira42` → `'ok'`; `lareira4` → `'wrong'`; sem cabeçalho → `'wrong'`.

`enrich.test.ts`:
- `allowedForMode(null, {mode:'casal'})` é `true`.
- `allowedForMode(null, {mode:'familia', familyAgeLimit:'12'})` é `false`.
- `allowedForMode({value:'14',source:'BR'}, {mode:'familia', familyAgeLimit:'12'})` é `false`.
- `allowedForMode({value:'10',source:'BR'}, {mode:'familia', familyAgeLimit:'12'})` é `true`.

- [ ] **Step 3: Rodar e ver falhar**

Run: `npx vitest run netlify/lib`
Expected: FAIL, porque os módulos e exports ainda não existem.

- [ ] **Step 4: Implementar**

- `blobsStore()` (interno) usa `getStore({ name: 'favoritos', consistency: 'strong' })` com as chaves `${mode}/${id}`. O `list` faz `store.list({ prefix: \`${mode}/\` })` e `get(key, { type: 'json' })` de cada chave, até 8 em paralelo, com `settleWithLimit`.
- `getFavoritesStore()` cria o `blobsStore` na primeira chamada, sem fazer isso ao importar o módulo, ou devolve o store injetado.
- `checkHouseCode` compara SHA-256 do esperado e do recebido com `crypto.timingSafeEqual`.
- `keepCard` passa a usar `allowedForMode`.
- `discover.mts` importa `settleWithLimit` de `concurrency.ts` e usa `fetchCard`.
- `.env.example` ganha `HOUSE_CODE=`. O README ganha a seção "Favoritos da casa": crie `HOUSE_CODE` no `.env` e nas variáveis do Netlify, com pelo menos 6 caracteres e nada óbvio. Sem ele, os favoritos ficam só para leitura.

- [ ] **Step 5: Rodar todos os testes**

Run: `npm test`
Expected: PASS, incluindo os de `discover` já existentes.

- [ ] **Step 6: Commit**

```bash
git add -A netlify/lib netlify/functions/discover.mts shared/types.ts package.json package-lock.json .env.example README.md
git commit -m "feat: store de favoritos, código da casa e utilitários"
```

---

### Task 2: `PUT` e `DELETE /api/favorites/:mode/:id`

**Files:**
- Create: `netlify/functions/favorites.mts`
- Test: `netlify/tests/favorites.test.ts`

**Interfaces:**
- Consumes: `getFavoritesStore`, `setFavoritesStoreForTests`, `memoryStore`, `checkHouseCode`, `fetchCard`, `allowedForMode`, `parseFilters`, `errorResponse` (Task 1 e código existente).
- Produces: `export default async (req: Request, context: Context): Promise<Response>`; `export const config: Config = { path: ['/api/favorites', '/api/favorites/:mode/:id'] }`. `PUT` e `DELETE` recebem `?house=&ageLimit=` na query. Respostas: `PUT` → `200 { ok: true }`; `DELETE` → `200 { ok: true }`; métodos fora de GET, PUT e DELETE → `405`.

- [ ] **Step 1: Escrever os testes que falham**

Montagem: `setFavoritesStoreForTests(memoryStore())` no `beforeEach`, `process.env.HOUSE_CODE = 'lareira42'` e o mock de fetch do TMDB no padrão de `movie-meta.test.ts`. O filme 10 tem BR `'L'`, o filme 20 tem BR `'16'` e o filme 30 não tem classificação. Testes:
- `put sem cabeçalho → 401` e `put com código errado → 401`; o store continua vazio.
- `sem HOUSE_CODE → 503` com `error` contendo `"configure HOUSE_CODE"`.
- `put casal/10 com código → 200`; o store tem `{ id: 10, title, rating: { value: 'L', source: 'BR' } }` e um `addedAt` válido.
- `put repetido mantém addedAt`: o primeiro `addedAt` é igual ao do segundo `PUT`.
- `put familia/20 com ageLimit=12 → 422`; `put familia/30 → 422`; `put casal/20 → 200`.
- `mode inválido → 400`; `id 'abc' → 400`.
- `TMDB 404 → 404`, sem gravar nada.
- `limite`: com 200 registros no Casal, `put casal/10` → `409` e `error` igual a `"Limite de 200 favoritos"`; `put` de um ID que já está na lista → `200`.
- `delete casal/10 → 200` e some do store; `delete` de um ID ausente → `200`; `delete` sem código → `401`.
- `PUT` simultâneo de `casal/10` e `casal/20` com `Promise.all` → os dois ficam no store (Review Focus 1).

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run netlify/tests/favorites.test.ts`
Expected: FAIL, porque o módulo não existe.

- [ ] **Step 3: Implementar `PUT` e `DELETE` em `favorites.mts`**

A ordem das checagens é: método, `mode` e `id`, `HOUSE_CODE` no servidor (503), código (401), `parseFilters` com `mode` e a query (400), e o filme no TMDB (`errorResponse`). Depois vêm a Família (422) e o limite (409, só para IDs novos). Neste passo, o `GET` responde 405. O `GET` vem na Task 3.

- [ ] **Step 4: Rodar os testes**

Run: `npx vitest run netlify/tests/favorites.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add netlify/functions/favorites.mts netlify/tests/favorites.test.ts
git commit -m "feat: adicionar e remover favoritos com código da casa"
```

---

### Task 3: `GET /api/favorites` e `GET /api/search`

**Files:**
- Modify: `netlify/functions/favorites.mts`
- Create: `netlify/functions/search.mts`
- Test: `netlify/tests/favorites.test.ts` (acrescentar), `netlify/tests/search.test.ts`

**Interfaces:**
- Consumes: Task 1 e Task 2.
- Produces:
  - `GET /api/favorites?mode=&house=&ageLimit=` → `FavoritesResponse`.
  - `search.mts`: `export const config: Config = { path: '/api/search' }`. `GET /api/search?q=&mode=&house=&ageLimit=` → `SearchResponse`, `400` para `q` inválido.
  - O orçamento sai de `Number(process.env.FAVORITES_BUDGET_MS) || 6000`, para os testes poderem encurtá-lo.

- [ ] **Step 1: Escrever os testes que falham**

Em `favorites.test.ts`, com registros prontos no store:
- `GET casal` devolve `results` ordenados por `addedAt` decrescente, com `providers` atuais do TMDB e `writable: true`.
- Sem `HOUSE_CODE` → `200` e `writable: false`.
- `GET` não exige código.
- TMDB `500` para o filme 10 → o item vem com `stale: true`, `providers` `{flatrate:[],rent:[],buy:[]}`, a `rating` guardada e o status geral `200`.
- Família, `ageLimit=12`: um registro com BR `'16'` não aparece e **continua no store**. Um registro `stale` com a `rating` guardada `'16'` também não aparece. Um registro `stale` com a `rating` guardada `'L'` aparece.
- Orçamento: com `FAVORITES_BUDGET_MS=50` e o fetch do filme 20 sem responder (Promise pendente), a resposta chega com o filme 20 `stale: true` e o filme 10 normal.

Em `search.test.ts`:
- `q` com `' a '` → `400`; com 101 caracteres → `400`.
- `q=amelie` → chama `/3/search/movie` com `query=amelie`, `language=pt-BR`, `include_adult=false`, `page=1`. Devolve cartões na ordem do TMDB. Um detalhe que falha é pulado.
- Família, `ageLimit=12`: filmes `'16'` e filmes sem classificação somem; Casal: aparecem.
- Não aplica a nota mínima: um resultado com `vote_average` 4 aparece.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run netlify/tests/favorites.test.ts netlify/tests/search.test.ts`
Expected: FAIL nos testes novos.

- [ ] **Step 3: Implementar**

`GET`: carrega `store.list(mode)` e ordena por `addedAt`. Para cada registro, faz `Promise.race` entre `fetchCard` e um temporizador até `inicio + orçamento`, com `settleWithLimit(…, 8, …)`. O que falhar ou estourar vira o cartão montado da cópia guardada, com `stale: true` e `isHouse: false`. Por fim, filtra com `allowedForMode(card.rating, f)`. A busca usa `tmdbGet('/search/movie', …)`, `settleWithLimit` e `fetchCard`, e filtra com `allowedForMode`.

- [ ] **Step 4: Rodar todos os testes**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add netlify/functions netlify/tests
git commit -m "feat: listar favoritos com orçamento de tempo e busca por nome"
```

---

### Task 4: Cliente da API, código no aparelho e `whereToWatch`

**Files:**
- Modify: `src/api.ts`, `src/format.ts`
- Create: `src/houseCode.ts`
- Test: `src/api.test.ts`, `src/houseCode.test.ts`, `src/format.test.ts` (criar se não existir)

**Interfaces:**
- Produces:
  - `class ApiError extends Error { constructor(message: string, public status: number | null) }`. `status` é `null` quando não há conexão.
  - `fetchFavorites(f: Filters): Promise<FavoritesResponse>`.
  - `addFavorite(f: Filters, id: number, code: string): Promise<void>`.
  - `removeFavorite(f: Filters, id: number, code: string): Promise<void>`.
  - `searchMovies(f: Filters, q: string, signal?: AbortSignal): Promise<SearchResponse>`.
  - As quatro funções enviam só `mode`, `house` e `ageLimit` na query (mais `q` na busca). As gravações enviam `X-House-Code`.
  - `loadHouseCode(): string | null`; `saveHouseCode(code: string): void`, que faz `trim` e ignora texto vazio; `clearHouseCode(): void`. A chave é `catalogo-filmes:house-code`, e tudo fica em `try/catch`.
  - `whereToWatch(card: FavoriteCard | MovieCard, houseIds: number[]): string`.

- [ ] **Step 1: Escrever os testes que falham**

- `api.test.ts`:
  - `addFavorite(f casal, 10, 'lareira42')` faz `PUT /api/favorites/casal/10?…`, com o cabeçalho `X-House-Code: lareira42` e uma query sem nenhum parâmetro `code`;
  - uma resposta `401` lança `ApiError` com `status 401`;
  - `searchMovies(f, 'amelie')` monta `q=amelie&mode=…`.
- `houseCode.test.ts`:
  - `saveHouseCode(' lareira42 ')` faz `loadHouseCode()` devolver `'lareira42'` (Review Focus 2);
  - `saveHouseCode('  ')` não salva;
  - `clearHouseCode()` faz `loadHouseCode()` devolver `null`.
- `format.test.ts`, com `houseIds=[8,119]`:
  - flatrate Netflix(8) → `'Na Netflix'`;
  - flatrate Amazon Prime Video(119) → `'No Prime Video'`;
  - flatrate só Disney Plus(337) → `'Assinatura: Disney Plus'`;
  - só rent → `'Aluguel ou compra'`;
  - nada → `'Fora dos streamings'`;
  - `stale: true` → `'Sem dados de onde assistir agora'` *(decisão do plano: um item `stale` não tem providers, e "Fora dos streamings" seria enganoso)*.
  - Regra para serviço da casa: nome que contém `Prime` → `'No Prime Video'`; contém `Netflix` → `'Na Netflix'`; outros → `` `Em ${name}` ``.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/api.test.ts src/houseCode.test.ts src/format.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

`get` passa a aceitar `init?: RequestInit` e a preencher `ApiError.status`.

- [ ] **Step 4: Rodar todos os testes**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/api.ts src/format.ts src/houseCode.ts src/*.test.ts
git commit -m "feat: cliente dos favoritos, código no aparelho e onde assistir"
```

---

### Task 5: Hook `useFavorites`

**Files:**
- Create: `src/useFavorites.ts`
- Test: `src/useFavorites.test.ts` (`// @vitest-environment jsdom`, `renderHook` do Testing Library)

**Interfaces:**
- Consumes: Task 4.
- Produces:

```ts
export interface FavoritesState {
  items: FavoriteCard[];
  loading: boolean;
  error: string | null;
  writable: boolean;
  isFavorite(id: number): boolean;
  toggle(card: MovieCard): void;
  needsCode: boolean;        // painel do código aberto
  wrongCode: boolean;        // última tentativa deu 401
  submitCode(code: string): void;
  cancelCode(): void;
  notice: string | null;     // mensagem curta de erro de gravação
  dismissNotice(): void;
  reload(): void;
}
export function useFavorites(filters: Filters): FavoritesState;
```

- [ ] **Step 1: Escrever os testes que falham**

Os testes simulam `fetch` com respostas por rota.
- Carrega ao montar e recarrega quando muda `filters.mode` ou `filters.familyAgeLimit` (Review Focus 5). Verifique o novo `ageLimit` na URL.
- Trocar o perfil durante o carregamento: a resposta atrasada do Casal chega depois da da Família e é ignorada; `items` fica com a lista da Família (Review Focus 3).
- `toggle` sem código salvo → `needsCode` fica `true` e nenhuma gravação é feita. `submitCode('lareira42')` salva o código e grava o `PUT`.
- Com código, `toggle` de um filme novo: ele aparece **na hora** no topo de `items` e `isFavorite` dá `true`. O `PUT` responde 500 → o filme sai de `items` e `notice` fica `"Não deu para salvar. Tente de novo."`.
- `toggle` de um favorito → ele sai na hora e faz `DELETE`.
- `401` → apaga o código, desfaz a mudança, `needsCode` e `wrongCode` ficam `true`. Ao reenviar, o filme é gravado.
- `422` → `notice` igual a `"Esse filme passa do limite de idade da Família."`; `409` → `"Limite de 200 favoritos"`.
- `writable: false` → `toggle` não faz nada.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/useFavorites.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

Use um contador de requisições numa `ref` para descartar respostas antigas. O filme pendente fica numa `ref` enquanto o código é pedido. A atualização otimista guarda o estado anterior de `items` para poder desfazer.

- [ ] **Step 4: Rodar os testes**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/useFavorites.ts src/useFavorites.test.ts
git commit -m "feat: hook de favoritos com atualização otimista"
```

---

### Task 6: Tela de Favoritos, barra inferior, painel do código e botão nos detalhes

**Files:**
- Create: `src/components/BottomNav.tsx`, `src/components/FavoritesScreen.tsx`, `src/components/HouseCodeDialog.tsx`
- Modify: `src/App.tsx`, `src/components/MovieDetailSheet.tsx`, `src/components/Header.tsx`, `src/components/SettingsPanel.tsx`, `src/styles.css` (só a estrutura nova: grade, barra fixa e `padding-bottom` do app; as cores vêm na Task 7)
- Test: `src/App.test.tsx` (acrescentar; o mock de fetch ganha `/api/favorites` e `/api/search`)

**Interfaces:**
- Consumes: `useFavorites` (Task 5), `whereToWatch`, `loadHouseCode`, `clearHouseCode` (Task 4).
- Produces:
  - `BottomNav({ view, onChange }: { view: 'descobrir' | 'favoritos'; onChange(v): void })`: um `<nav aria-label="Navegação">` com os botões "Descobrir" e "Favoritos". O ativo tem `aria-current="page"`.
  - `FavoritesScreen({ filters, fav, onOpen }: { filters: Filters; fav: FavoritesState; onOpen(c: MovieCard): void })`.
  - `HouseCodeDialog({ wrong, onSubmit, onCancel })`: um `dialog` com `aria-label="Código da casa"`, um campo com rótulo "Código da casa" e o botão "Salvar". Com `wrong`, mostra "Código incorreto. Tente de novo.".
  - `MovieDetailSheet` ganha a prop `favorite: { active: boolean; disabled: boolean; label: string; onToggle(): void }`.
  - `Header` ganha a prop `showFilters: boolean`.

- [ ] **Step 1: Escrever os testes que falham** (em `App.test.tsx`)

- A barra inferior aparece depois do perfil. Tocar em "Favoritos" mostra o título "Para rever" (Família) ou "Os que nos marcaram" (Casal). Os botões "Só os nossos" e "Filtros" somem.
- Voltar a "Descobrir" **não** faz nova chamada a `/api/discover`: `discoverUrls.length` continua igual.
- A lista mostra os pôsteres e o texto `"2 filmes · Casal"`. Lista vazia → o texto exato da spec.
- `writable: false` → aviso "Favoritos só para ver: o código da casa não está configurado no servidor." e o coração dos detalhes desativado.
- Nos detalhes (Casal), o botão "♡ Guardar nos favoritos do Casal"; na Família, "da Família". Tocar sem código abre o painel "Código da casa". Digitar e salvar → o `PUT` é feito, o botão vira "♥ Nos favoritos" e o filme aparece na tela de Favoritos.
- Busca: digitar "ame" → depois de 400 ms, uma chamada a `/api/search?q=ame`. Os resultados substituem a grade. O botão "Guardar Amélie" adiciona o filme. Limpar o campo volta à lista.
- Busca fora de ordem: digite "am", espere, depois "amelie". A resposta de "am" chega depois da de "amelie" e é descartada; só aparecem os resultados de "amelie" (Review Focus 4).
- ⚙️ Configurações: com código salvo, mostra "Código salvo neste aparelho" e o botão "Esquecer código". Esquecer → "Nenhum código salvo".
- Trocar de perfil volta para "Descobrir".

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/App.test.tsx`
Expected: FAIL nos testes novos; os antigos continuam passando.

- [ ] **Step 3: Implementar**

`App` guarda `view` e chama `useFavorites(filters)` uma vez. O hero e as fileiras ficam num contêiner com `hidden` quando `view === 'favoritos'`, para continuarem montados. A busca usa `AbortController` e um contador para descartar respostas antigas. A barra inferior é fixa, com `padding-bottom: env(safe-area-inset-bottom)`, e o `.app` ganha espaço embaixo para ela não cobrir o rodapé. A grade usa 2 colunas no celular e de 4 a 6 no computador. Cada resultado da busca mostra pôster, título e ano. Os cartões da grade são botões com `aria-label` igual ao título. Abaixo de cada um vai `whereToWatch`, e o toque abre `MovieDetailSheet`.

- [ ] **Step 4: Rodar todos os testes**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src
git commit -m "feat: tela de favoritos, barra inferior e coração nos detalhes"
```

---

### Task 7: Visual "Sala de estar"

**Files:**
- Modify: `src/styles.css`, `index.html`, `vite.config.ts`, `src/components/Header.tsx`, `src/components/Hero.tsx`, `src/components/ProfileGate.tsx`, `src/components/PosterCard.tsx`
- Create: `src/greeting.ts`
- Test: `src/greeting.test.ts`, `src/App.test.tsx` (atualizar textos)

**Interfaces:**
- Produces: `greeting(d: Date): 'Bom dia' | 'Boa tarde' | 'Boa noite'`. Faixas: 5h a 11h → "Bom dia"; 12h a 17h → "Boa tarde"; 18h a 4h → "Boa noite" *(decisão do plano: de madrugada também é "Boa noite")*.

- [ ] **Step 1: Escrever os testes que falham**

- `greeting.test.ts`: 4h → 'Boa noite', 5h → 'Bom dia', 11h59 → 'Bom dia', 12h → 'Boa tarde', 17h59 → 'Boa tarde', 18h → 'Boa noite'.
- `App.test.tsx`: trocar `'Quem vai assistir?'` por `'Quem vai assistir hoje?'` e `/Sorteia/` por `/Outra sugestão/`.
- Novos testes: o hero tem o texto "Sugestão para hoje"; o cabeçalho tem um `heading` com um dos três cumprimentos.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/greeting.test.ts src/App.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implementar**

- `index.html`: link do Google Fonts para `Fraunces:opsz,wght@9..144,400;9..144,600` e `Manrope:wght@400;500;700` com `display=swap`, e `theme-color` `#1b1714`. Em `vite.config.ts`, `theme_color` e `background_color` passam a `#1b1714`.
- `styles.css`: os tokens das Global Constraints em `:root`, e `font-family: 'Manrope', system-ui, sans-serif`. Títulos (`.hero-title`, `.row-title`, `.gate h1`, `.sheet h2`, saudação) em `'Fraunces', Georgia, serif`. Pôsteres com cantos de 14px, botões e pills totalmente arredondados, painéis e modal com 20px, e cerca de 32px entre fileiras.
- Hover do pôster: `scale(1.03)`. Transições de 150 a 200ms. `@media (prefers-reduced-motion: reduce)` zera animações e transforms.
- Sem `#e50914` nem `#141414`.
- `Hero`: cartão inset nas margens, com cantos arredondados e degradê para `--bg`. Mostra a etiqueta "Sugestão para hoje". O ▶ Trailer usa `--accent`/`--on-accent`, e o 🎲 passa a se chamar "🎲 Outra sugestão".
- `Header`: troca `🍿 Filmes` por `<h1 className="greeting">{greeting(new Date())}</h1>`. Ao rolar, o fundo fica translúcido com `backdrop-filter: blur(12px)`.
- `ProfileGate`: o título passa a ser "Quem vai assistir hoje?". Avatares circulares: Família `#8d9b78`, Casal `#d9895b`.
- `PosterCard` e CSS: etiquetas com fundo `--bg` translúcido e estrela da nota na cor terracota.

- [ ] **Step 4: Rodar os testes e o build**

Run: `npm test && npm run build`
Expected: os testes passam e o build termina sem erros de tipo.
Também confira com `grep -n "e50914\|141414" src/styles.css`, que não deve devolver nada.

- [ ] **Step 5: Conferir na tela**

Rode `npm run dev` com `HOUSE_CODE` no `.env` e abra http://localhost:8888 com largura de celular (390px) e de computador. Confira a tela de perfis, o hero em cartão, as fileiras, a tela de Favoritos, o painel do código e o modal de detalhes. Não deve haver rolagem horizontal da página, e a barra inferior não pode cobrir o rodapé.

- [ ] **Step 6: Commit**

```bash
git add src index.html vite.config.ts
git commit -m "feat: visual Sala de estar"
```

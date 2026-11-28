# Visual premium "veludo e latão" + seletor de gêneros — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar a identidade visual do app pela direção "veludo bordô e latão", com moldura dourada nos filmes de nota ≥ 8,0, e adicionar um seletor de gêneros que troca as fileiras por uma grade do gênero.

**Architecture:** Regras puras novas em `shared/` (lista de gêneros, limite premium) e `src/format.ts` (nota com vírgula). Dois componentes novos (`GenreBar` e `GenreGrid`) e um conjunto de ícones SVG (`Icons.tsx`). O `App` guarda o gênero escolhido num estado próprio, fora de `Filters`. O CSS de `src/styles.css` é reescrito sobre tokens novos. O servidor não muda.

**Tech Stack:** React 18 + TypeScript, Vite, Vitest + Testing Library (jsdom), Netlify Functions (sem mudanças).

**Spec:** `docs/superpowers/specs/2026-11-27-visual-premium-e-generos-design.md`

## Global Constraints

- Sem mudanças em `netlify/` nem no formato da API.
- Limite premium: `PREMIUM_MIN_SCORE = 8` (nota `>= 8.0`), definido só em `shared/config.ts`.
- Gêneros, na ordem: Ação 28, Aventura 12, Animação 16, Comédia 35, Drama 18, Fantasia 14, Ficção científica 878, Romance 10749, Suspense 53, Terror 27, Documentário 99. No perfil Família, Terror sai e entra Família 10751 logo depois de Animação. "Tudo" é a opção inicial (sem gênero).
- O gênero escolhido não vai para `Filters` nem para `localStorage`, e volta a "Tudo" ao trocar de perfil ou de filtros.
- Notas exibidas com vírgula: `8,4`.
- Fontes: Marcellus (títulos) e Figtree (texto). Saem Fraunces e Manrope.
- Tokens de cor (valores exatos): `--veludo #1c080c`, `--veludo-alto #3a1119`, `--superficie #2a0d13`, `--superficie-2 #3b151d`, `--marfim #f1e4d3`, `--marfim-suave #c9a99a`, `--latao #c8a15a`, `--latao-claro #e7cf9c`, `--latao-polido linear-gradient(135deg, #f6e2ae, #a8772e, #f6e2ae)`.
- Os nomes acessíveis dos botões existentes não mudam ("Configurações", "Outra sugestão", "Mais informações", "Trocar perfil (…)", "Só os nossos", "Filtros").
- Respeitar `prefers-reduced-motion`; foco visível em latão; contraste AA.
- Texto da interface em português, em frases (sentence case).

## Review Focus

1. Trocar "Só os nossos", filtros ou perfil com um gênero aberto: volta a "Tudo" e as fileiras reaparecem carregadas com os novos filtros (teste na Task 3).
2. Gênero sem nenhum filme com os filtros atuais: mensagem com direção, não uma tela vazia (teste na Task 3).
3. Nota exatamente 8,0 recebe a moldura, e 7,95 não. A nota exibida "8,0" não pode aparecer sem moldura por arredondamento (teste na Task 1: `isPremium` usa o mesmo arredondamento de 1 casa da exibição).
4. Família não oferece Terror e Casal não oferece Família (teste na Task 1).
5. Abrir a aba Favoritos com um gênero aberto e voltar: o gênero continua aberto e a barra só aparece em Descobrir (teste na Task 3).

---

### Task 1: Regras puras — gêneros, premium e nota com vírgula

**Files:**
- Create: `shared/genres.ts`, `shared/genres.test.ts`
- Modify: `shared/config.ts` (adicionar `PREMIUM_MIN_SCORE`), `src/format.ts`, `src/format.test.ts`

**Interfaces:**
- Produces:
  - `shared/genres.ts`: `export interface Genre { id: number; name: string }` e `export function genresFor(mode: Mode): Genre[]`
  - `shared/config.ts`: `export const PREMIUM_MIN_SCORE = 8;`
  - `src/format.ts`: `export function formatScore(v: number): string` (1 casa, vírgula) e `export function isPremium(v: number): boolean`

- [ ] **Step 1: Write the failing tests**

`shared/genres.test.ts`:
```ts
it('casal: lista tradicional na ordem, com Terror e sem Família', () =>
  expect(genresFor('casal').map((g) => g.name)).toEqual(
    ['Ação', 'Aventura', 'Animação', 'Comédia', 'Drama', 'Fantasia', 'Ficção científica', 'Romance', 'Suspense', 'Terror', 'Documentário']));
it('casal: IDs do TMDB', () =>
  expect(genresFor('casal').map((g) => g.id)).toEqual([28, 12, 16, 35, 18, 14, 878, 10749, 53, 27, 99]));
it('família: sem Terror e com Família depois de Animação', () => {
  const names = genresFor('familia').map((g) => g.name);
  expect(names).not.toContain('Terror');
  expect(names.slice(2, 4)).toEqual(['Animação', 'Família']);
  expect(genresFor('familia').find((g) => g.name === 'Família')?.id).toBe(10751);
});
```
`src/format.test.ts` (novo `describe`):
```ts
it('formatScore usa vírgula', () => { expect(formatScore(8.4)).toBe('8,4'); expect(formatScore(7)).toBe('7,0'); });
it('isPremium a partir de 8,0', () => {
  expect(isPremium(8)).toBe(true); expect(isPremium(8.7)).toBe(true);
  expect(isPremium(7.9)).toBe(false); expect(isPremium(7.95)).toBe(true); // aparece "8,0" → tem moldura
  expect(isPremium(7.94)).toBe(false);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run shared/genres.test.ts src/format.test.ts`
Expected: FAIL (módulo `./genres` inexistente; `formatScore`/`isPremium` não exportados)

- [ ] **Step 3: Implement**

`genresFor` monta a partir de uma lista base (a do casal) e, para `familia`, remove 27 e insere `{ id: 10751, name: 'Família' }` depois de 16. `isPremium(v)` compara `Math.round(v * 10) / 10 >= PREMIUM_MIN_SCORE`, o mesmo arredondamento de `formatScore` (`v.toFixed(1).replace('.', ',')`).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run shared/genres.test.ts src/format.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add shared/genres.ts shared/genres.test.ts shared/config.ts src/format.ts src/format.test.ts
git commit -m "feat: lista de gêneros, limite premium e nota com vírgula"
```

---

### Task 2: Ícones SVG, pôster premium e notas com vírgula nas telas

**Files:**
- Create: `src/components/Icons.tsx`
- Modify: `src/components/PosterCard.tsx`, `Hero.tsx`, `Header.tsx`, `MovieDetailSheet.tsx`, `FavoritesScreen.tsx`, `BottomNav.tsx`, `src/App.test.tsx`

**Interfaces:**
- Consumes: `formatScore`, `isPremium` (Task 1)
- Produces:
  - `Icons.tsx`: componentes sem props obrigatórias, todos `aria-hidden` e `stroke="currentColor"` com traço de 1,5: `IconSettings`, `IconShuffle`, `IconInfo`, `IconPlay`, `IconChevronDown`, `IconHome`, `IconCompass`, `IconHeart({ filled?: boolean })`.
  - `PosterCard` recebe `className` `poster-card premium` quando `isPremium(card.voteAverage)`. O selo de nota é `<span className="poster-score">★ {formatScore(v)}</span>`.
  - O selo "Temos" vira `<span className="tag-house" role="img" aria-label="Temos"><IconHome/></span>`.
  - O pôster da grade de favoritos (`.fav-poster`) também ganha `premium` pela mesma regra.

- [ ] **Step 1: Write/adjust the failing tests in `src/App.test.tsx`**

- Em "desligar Só os nossos…", trocar `queryByText('🏠')`/`getAllByText('🏠')` por `queryByRole('img', { name: 'Temos' })`/`getAllByRole('img', { name: 'Temos' })`, e o título do teste para "mostra o selo Temos".
- Novo teste:
```ts
test('pôster com nota 8,0 ou mais tem moldura premium; nota com vírgula', async () => {
  byGenre[''] = { results: [card({ id: 7, title: 'O Poderoso Chefão', voteAverage: 8.7 }), card({ id: 8, title: 'Duna', voteAverage: 7.9 })] };
  await enter();
  const top = await screen.findByRole('region', { name: 'Os mais bem avaliados' });
  const chefao = await within(top).findByRole('button', { name: /O Poderoso Chefão/ });
  expect(chefao).toHaveClass('premium');
  expect(within(chefao).getByText('★ 8,7')).toBeInTheDocument();
  expect(within(top).getByRole('button', { name: /Duna/ })).not.toHaveClass('premium');
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run src/App.test.tsx`
Expected: FAIL nos dois testes acima; os demais passam

- [ ] **Step 3: Implement**

- Trocar os emojis de interface pelos ícones: ⚙️ no Header, ▾ no seletor de perfil e no botão "Filtros", ▶ ⓘ 🎲 no Hero e nos detalhes, ◉ ♡ na BottomNav, 🔍 no placeholder da busca (retirar do texto). Os rótulos de texto ficam iguais.
- Mantém o "✓ " de "Só os nossos" e os ♥/♡ dos rótulos de favorito, porque os testes usam esses nomes.
- Usar `formatScore` em `Hero` e `MovieDetailSheet` (mantém o `★` e a regra `showScore` do stale).

- [ ] **Step 4: Run all tests**

Run: `npm test`
Expected: PASS (todos)

- [ ] **Step 5: Commit**

```bash
git add src/components src/App.test.tsx
git commit -m "feat: ícones SVG, moldura premium em notas 8+ e notas com vírgula"
```

---

### Task 3: Barra de gêneros e grade do gênero

**Files:**
- Create: `src/components/GenreBar.tsx`, `src/components/GenreGrid.tsx`
- Modify: `src/App.tsx`, `src/App.test.tsx`

**Interfaces:**
- Consumes: `genresFor`, `Genre` (Task 1); `PosterCard` (Task 2); `fetchDiscover(f, page)` (existente)
- Produces:
  - `GenreBar({ genres: Genre[]; selected: number | null; onSelect: (id: number | null) => void })` é um `<nav aria-label="Gêneros" className="genre-bar">` com um botão "Tudo" e um botão por gênero, cada um com `aria-pressed`.
  - `GenreGrid({ genre: Genre; filters: Filters; onOpen: (c: MovieCard) => void })` é uma `<section aria-label={genre.name} className="genre-grid">` com `<h2>` igual ao nome, uma grade de `PosterCard` (`showHouseBadge={!filters.soNossos}`) e o botão "Ver mais" quando `nextPage !== null`.
  - Estados da grade: 12 pôsteres `skeleton` enquanto carrega. Vazio: `Nenhum filme de {nome} com esses filtros.` seguido de ` Desligue “Só os nossos” para ver aluguel e compra.` quando `soNossos`, ou ` Tente baixar a nota mínima em Configurações.` caso contrário. Erro: `Não deu para carregar {nome}.` com o botão "Tentar de novo".
  - `App`: `const [genreId, setGenreId] = useState<number | null>(null)`. `change()` e `chooseProfile()` fazem `setGenreId(null)`. As fileiras (`<main className="rows">`) continuam montadas, com `hidden={genreId !== null}`, para preservar o destaque e o que já carregou. A `GenreBar` fica entre o `Hero` e as fileiras, dentro do bloco de Descobrir. A `GenreGrid` recebe `key={`${genreId}-${generation}`}`.

- [ ] **Step 1: Write the failing tests in `src/App.test.tsx`**

```ts
test('escolher Comédia troca as fileiras por uma grade de comédias; Tudo volta', async () => {
  byGenre['35'] = { results: [card({ id: 20, title: 'Curtindo a Vida Adoidado' })], nextPage: 2 };
  await enter('Casal');
  const bar = await screen.findByRole('navigation', { name: 'Gêneros' });
  fireEvent.click(within(bar).getByRole('button', { name: 'Comédia' }));
  const grid = await screen.findByRole('region', { name: 'Comédia' });
  expect(await within(grid).findByRole('button', { name: /Curtindo a Vida Adoidado/ })).toBeInTheDocument();
  expect(within(bar).getByRole('button', { name: 'Comédia' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.queryByRole('region', { name: 'Os mais bem avaliados' })).not.toBeInTheDocument(); // hidden
  expect(discoverUrls.at(-1)?.searchParams.get('genres')).toBe('35');
  fireEvent.click(within(grid).getByRole('button', { name: 'Ver mais' }));
  await waitFor(() => expect(discoverUrls.at(-1)?.searchParams.get('page')).toBe('2'));
  fireEvent.click(within(bar).getByRole('button', { name: 'Tudo' }));
  expect(await screen.findByRole('region', { name: 'Os mais bem avaliados' })).toBeInTheDocument();
});

test('Família não oferece Terror e oferece Família', async () => {
  await enter('Família');
  const bar = await screen.findByRole('navigation', { name: 'Gêneros' });
  expect(within(bar).queryByRole('button', { name: 'Terror' })).not.toBeInTheDocument();
  expect(within(bar).getByRole('button', { name: 'Família' })).toBeInTheDocument();
});

test('gênero sem filmes mostra mensagem com direção', async () => {
  await enter('Casal');
  fireEvent.click(within(await screen.findByRole('navigation', { name: 'Gêneros' })).getByRole('button', { name: 'Terror' }));
  expect(await screen.findByText(/Nenhum filme de Terror com esses filtros\. Desligue “Só os nossos”/)).toBeInTheDocument();
});

test('trocar "Só os nossos" com gênero aberto volta para Tudo', async () => {
  byGenre['35'] = { results: [card({ id: 20, title: 'Curtindo a Vida Adoidado' })] };
  await enter('Casal');
  fireEvent.click(within(await screen.findByRole('navigation', { name: 'Gêneros' })).getByRole('button', { name: 'Comédia' }));
  await screen.findByRole('region', { name: 'Comédia' });
  fireEvent.click(screen.getByRole('button', { name: /Só os nossos/ }));
  expect(await screen.findByRole('region', { name: 'Os mais bem avaliados' })).toBeInTheDocument();
  expect(screen.queryByRole('region', { name: 'Comédia' })).not.toBeInTheDocument();
});

test('ir aos Favoritos e voltar mantém o gênero; barra só em Descobrir', async () => {
  byGenre['35'] = { results: [card({ id: 20, title: 'Curtindo a Vida Adoidado' })] };
  await enter('Casal');
  fireEvent.click(within(await screen.findByRole('navigation', { name: 'Gêneros' })).getByRole('button', { name: 'Comédia' }));
  await screen.findByRole('region', { name: 'Comédia' });
  await goFav();
  expect(screen.queryByRole('navigation', { name: 'Gêneros' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Descobrir/ }));
  expect(await screen.findByRole('region', { name: 'Comédia' })).toBeInTheDocument();
});
```
(`goFav` já existe no arquivo. O bloco de Descobrir usa `hidden`, por isso as consultas por papel ignoram o que está escondido.)

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run src/App.test.tsx`
Expected: FAIL nos cinco testes novos (não existe a navegação "Gêneros")

- [ ] **Step 3: Implement `GenreBar`, `GenreGrid` and the wiring in `App`**

`GenreGrid` faz o próprio carregamento com `fetchDiscover({ ...filters, genreIds: [genre.id] }, page)`, com o mesmo padrão de `alive`/`mounted` de `Row.tsx` para ignorar respostas de filtros antigos. Juntar páginas sem repetir `id`.

- [ ] **Step 4: Run all tests**

Run: `npm test`
Expected: PASS (todos)

- [ ] **Step 5: Commit**

```bash
git add src/components/GenreBar.tsx src/components/GenreGrid.tsx src/App.tsx src/App.test.tsx
git commit -m "feat: seletor de gêneros com grade do gênero escolhido"
```

---

### Task 4: Identidade visual "veludo e latão"

**Files:**
- Modify: `index.html` (fontes e `theme-color`), `src/styles.css` (reescrita), `public/manifest*` se tiver `theme_color`/`background_color`, `vite.config.ts` se o manifest do PWA estiver lá

**Interfaces:**
- Consumes: classes já existentes, mais `.premium`, `.genre-bar`, `.genre-grid` e `.tag-house` (Tasks 2–3)

- [ ] **Step 1: Fontes e cor do navegador**

Em `index.html`, a URL do Google Fonts carrega `family=Marcellus&family=Figtree:wght@400;500;700`, e `theme-color` vira `#1c080c`. As cores do manifest do PWA (`theme_color`/`background_color`) também viram `#1c080c`.

- [ ] **Step 2: Reescrever `src/styles.css` sobre os tokens da seção Global Constraints**

Valores que o spec fixa:
- `body`: fundo `radial-gradient(120% 60% at 50% 0%, var(--veludo-alto) 0%, var(--veludo) 60%)` fixo sobre `var(--veludo)`.
- Títulos (`h1, h2, .row-title, .hero-title, .greeting`) em Marcellus, peso 400. O resto em Figtree.
- `.hero` em arco de palco: `border-radius: min(40vw, 220px) min(40vw, 220px) 16px 16px / 120px 120px 16px 16px`, com duplo filete por dentro: `box-shadow: inset 0 0 0 1.5px var(--latao), inset 0 0 0 6px var(--veludo), inset 0 0 0 7px rgba(200,161,90,.5)`. O conteúdo fica centralizado e a nota em `--latao-claro`.
- `.poster-card.premium, .fav-poster.premium`: `border: 2px solid transparent; background: var(--superficie-2) padding-box, var(--latao-polido) border-box; box-shadow: 0 0 18px rgba(232,196,120,.35)`. O `.poster-score` interno vira uma pílula escura com borda de latão e texto `--latao-claro`.
- `.genre-bar`: uma linha com rolagem horizontal, sem barra de rolagem visível e `position: sticky` logo abaixo do cabeçalho. Pílulas discretas em `--marfim-suave`; a de `aria-pressed='true'` usa fundo `var(--latao-polido)`, texto `var(--veludo)` e peso 700.
- `.genre-grid` com colunas `repeat(3,1fr)`, `repeat(5,1fr)` a partir de 600px e `repeat(7,1fr)` a partir de 1100px. Os pôsteres preenchem a coluna (`flex: none; width: 100%`).
- Foco: `outline: 2px solid var(--latao)`. Chips ativos e o item ativo da barra inferior em latão.
- Avatares do perfil com aro `box-shadow: 0 0 0 2px var(--latao)`, e as cores de fundo `--superficie-2` (Família) e `--veludo-alto` (Casal).
- Manter o bloco `prefers-reduced-motion`.

Ficam com quem constrói: a escala de tipos, os espaçamentos e o topo do `sticky` da barra de gêneros. Se a área segura do iPhone atrapalhar, deixar a barra parada.

- [ ] **Step 3: Build e testes**

Run: `npm run build && npm test`
Expected: build sem erros de tipo e testes PASS

- [ ] **Step 4: Conferir na tela**

Run: `npm run dev:vite`. Abrir em 375px e em 1280px e conferir:
- arco do destaque proporcional;
- moldura só nos pôsteres de nota 8,0 ou mais;
- barra de gêneros grudando sob o cabeçalho;
- grade com 3 e com 7 colunas;
- painéis legíveis;
- foco visível ao navegar com Tab.

Sem `TMDB_TOKEN`, as fileiras ficam vazias. Usar `npm run dev`, que levanta as funções com o `.env`.

- [ ] **Step 5: Commit**

```bash
git add index.html src/styles.css public vite.config.ts
git commit -m "style: identidade visual veludo e latão"
```

# Ajustes do perfil Família e da moldura dourada — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Moldura só com nota ≥ 8 crua, Família com gêneros enxutos e classificação fixa em 10 anos, e um toque visual "palquinho + gêneros com desenhos" só no perfil Família.

**Architecture:** Regras puras em `src/format.ts`, `shared/genres.ts`, `shared/rows.ts` e `shared/config.ts`. A idade fixa é aplicada no carregamento das configurações do aparelho (`src/settings.ts`), e o seletor sai do painel. O visual do Família é escopado por `data-perfil="familia"` no `.app`. Os ícones de gênero vêm de um mapa por id do gênero, renderizado pela `GenreBar` só no Família.

**Tech Stack:** React 18 + TypeScript, Vite, Vitest + Testing Library (jsdom).

**Spec:** `docs/superpowers/specs/2026-11-28-ajustes-perfil-familia-design.md`

## Global Constraints

- `isPremium(v)` = `v >= 8` com a nota crua, sem arredondar. `PREMIUM_MIN_SCORE` continua sendo a única fonte do 8.
- `formatScore` **corta** a segunda casa decimal, com tolerância de ponto flutuante: 7,95 → "7,9"; 8 → "8,0"; 8,4 → "8,4". Continua com vírgula.
- Gêneros do Família, na ordem: Ação 28, Aventura 12, Animação 16, Família 10751, Fantasia 14, Ficção científica 878. O Casal não muda.
- Fileiras do Família: Os mais bem avaliados, Animação 16, Família 10751, Aventura 12, Fantasia 14. O Casal não muda.
- `FAMILY_AGE_LIMIT = '10'` em `shared/config.ts`. Vale sempre, inclusive sobre um "12" já salvo no aparelho. O seletor "Idade máxima no modo Família" sai das Configurações.
- O visual do Família só existe sob `.app[data-perfil="familia"]`. Cores, fontes, Casal e a tela de perfis não mudam.
- Sem animação decorativa. As estrelas são estáticas. Respeitar `prefers-reduced-motion`.
- Os nomes acessíveis dos botões de gênero continuam só o texto (ex.: "Aventura"). Os ícones são `aria-hidden`.
- Sem mudanças em `netlify/`.

## Review Focus

1. Um aparelho com `familyAgeLimit: '12'` salvo abre o app e as buscas da Família pedem `ageLimit=10` (teste na Task 1).
2. Nota 7,95 aparece "7,9" sem moldura, e 8,0 aparece "8,0" com moldura. Nunca "8,0" sem moldura (teste na Task 1).
3. "Restaurar padrões" nas Configurações não reintroduz outra idade (coberto: `DEFAULT_FILTERS.familyAgeLimit` passa a ser `FAMILY_AGE_LIMIT`; teste na Task 1).
4. Trocar para Casal remove o palco e os ícones, sem sobrar estilo do Família (teste na Task 2).
5. No celular de 375px, as cortinas não cobrem o título do destaque (conferência visual na Task 2).

---

### Task 1: Regras — moldura crua, gêneros e fileiras do Família, idade fixa 10

**Files:**
- Modify: `src/format.ts`, `src/format.test.ts`, `shared/genres.ts`, `shared/genres.test.ts`, `shared/rows.ts`, `shared/rows.test.ts`, `shared/config.ts`, `shared/config.test.ts`, `src/settings.ts`, `src/settings.test.ts`, `src/components/SettingsPanel.tsx`, `src/App.test.tsx`

**Interfaces:**
- Produces: `shared/config.ts` → `export const FAMILY_AGE_LIMIT: BrRating = '10'`; `DEFAULT_FILTERS.familyAgeLimit === FAMILY_AGE_LIMIT`. `genresFor('familia')` e `rowsFor('familia')` com as listas novas.

- [ ] **Step 1: Ajustar/escrever os testes que falham**

`src/format.test.ts`: troque o bloco `isPremium` e acrescente o corte:
```ts
it('formatScore corta a segunda casa', () => {
  expect(formatScore(7.95)).toBe('7,9'); expect(formatScore(8)).toBe('8,0');
  expect(formatScore(8.4)).toBe('8,4'); expect(formatScore(7.3)).toBe('7,3'); expect(formatScore(6.999)).toBe('6,9');
});
it('isPremium só com nota crua >= 8', () => {
  expect(isPremium(8)).toBe(true); expect(isPremium(8.7)).toBe(true);
  expect(isPremium(7.95)).toBe(false); expect(isPremium(7.999)).toBe(false);
});
```
`shared/genres.test.ts`, no lugar do teste do Família:
```ts
it('família: só os gêneros infantis, na ordem', () =>
  expect(genresFor('familia').map((g) => [g.id, g.name])).toEqual([
    [28, 'Ação'], [12, 'Aventura'], [16, 'Animação'], [10751, 'Família'], [14, 'Fantasia'], [878, 'Ficção científica']]));
```
`shared/rows.test.ts`: `expect(rowsFor('familia').map((r) => r.genreId)).toEqual([null, 16, 10751, 12, 14]);`

`shared/config.test.ts`: o objeto esperado passa a ter `familyAgeLimit: '10'`, e um novo `expect(FAMILY_AGE_LIMIT).toBe('10')`.

`src/settings.test.ts`, teste novo:
```ts
test('idade da Família é sempre 10, mesmo com 12 salvo no aparelho', () => {
  localStorage.setItem(KEY, JSON.stringify({ mode: 'familia', familyAgeLimit: '12' }));
  expect(loadSettings().familyAgeLimit).toBe('10');
});
```
`src/App.test.tsx`, testes novos:
```ts
test('Família pede ageLimit=10 mesmo com 12 salvo', async () => {
  localStorage.setItem('catalogo-filmes:settings', JSON.stringify({ familyAgeLimit: '12' }));
  await enter('Família');
  await screen.findByRole('region', { name: 'Animação' });
  expect(discoverUrls.every((u) => u.searchParams.get('ageLimit') === '10')).toBe(true);
});
test('Configurações não oferecem mais a idade da Família', async () => {
  await enter();
  fireEvent.click(screen.getByRole('button', { name: 'Configurações' }));
  expect(screen.queryByLabelText(/Idade máxima/)).not.toBeInTheDocument();
});
test('nota 7,95 aparece 7,9 sem moldura', async () => {
  byGenre[''] = { results: [card({ id: 31, title: 'Quase', voteAverage: 7.95 })] };
  await enter();
  const b = await within(await screen.findByRole('region', { name: 'Os mais bem avaliados' })).findByRole('button', { name: /Quase/ });
  expect(b).not.toHaveClass('premium');
  expect(within(b).getByText('★ 7,9')).toBeInTheDocument();
});
```
Confira também se algum teste existente do App depende da fileira "Comédia" no Família ou do seletor de idade, e ajuste-o para a regra nova.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/format.test.ts shared src/settings.test.ts src/App.test.tsx`
Expected: FAIL nos testes acima

- [ ] **Step 3: Implementar**

- `formatScore`: `(Math.floor(v * 10 + 1e-6) / 10).toFixed(1).replace('.', ',')`.
- `isPremium`: `v >= PREMIUM_MIN_SCORE`.
- `FAMILIA_GENRES` como lista explícita com os 6 gêneros na ordem fixada. A fileira 35 sai de `ROWS.familia`.
- `loadSettings` devolve sempre `familyAgeLimit: FAMILY_AGE_LIMIT`, tanto no caminho feliz quanto nos padrões.
- Remover o `<label>` da idade em `SettingsPanel.tsx` e os imports que sobrarem (`BR_SCALE`, `BrRating`).

- [ ] **Step 4: Rodar tudo**

Run: `npm test && npx tsc --noEmit`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src shared
git commit -m "feat: moldura só com nota 8 crua, gêneros e fileiras do Família e idade fixa 10"
```

---

### Task 2: Visual do Família — palquinho, estrelas e gêneros com desenhos

**Files:**
- Modify: `src/components/Icons.tsx`, `src/components/GenreBar.tsx`, `src/App.tsx`, `src/styles.css`, `src/App.test.tsx`
- Reference (visual aprovado, opções A + B): `.superpowers/brainstorm/5131-1795881865/content/familia-ideias.html`

**Interfaces:**
- Consumes: `genresFor` (Task 1); `IconHome` já existe em `Icons.tsx`.
- Produces:
  - Em `Icons.tsx`, novos ícones no mesmo padrão `Svg`, todos `aria-hidden`: `IconBolt`, `IconMountain`, `IconSmile`, `IconCastle`, `IconRocket`.
  - `GenreBar` ganha a prop `showIcons: boolean`. Com ela, cada gênero mostra o ícone do mapa por id: 28→`IconBolt`, 12→`IconMountain`, 16→`IconSmile`, 10751→`IconHome`, 14→`IconCastle`, 878→`IconRocket`. Gênero sem ícone e "Tudo" ficam só com texto.
  - `App` coloca `data-perfil={filters.mode}` no `<div className="app">` e passa `showIcons={filters.mode === 'familia'}`.

- [ ] **Step 1: Testes que falham (`src/App.test.tsx`)**

```ts
test('Família: app marcado e gêneros com desenho; Casal sem', async () => {
  const { container } = render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Família' }));
  const bar = await screen.findByRole('navigation', { name: 'Gêneros' });
  expect(container.querySelector('.app')).toHaveAttribute('data-perfil', 'familia');
  const aventura = within(bar).getByRole('button', { name: 'Aventura' });
  expect(aventura.querySelector('svg')).not.toBeNull();
  expect(within(bar).getByRole('button', { name: 'Tudo' }).querySelector('svg')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Trocar perfil/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Casal' }));
  const bar2 = await screen.findByRole('navigation', { name: 'Gêneros' });
  expect(container.querySelector('.app')).toHaveAttribute('data-perfil', 'casal');
  expect(within(bar2).getByRole('button', { name: 'Aventura' }).querySelector('svg')).toBeNull();
});
```
(Monte com `render` direto para ter o `container`, porque `enter()` não o devolve.)

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/App.test.tsx`
Expected: FAIL no teste novo

- [ ] **Step 3: Implementar ícones, prop e atributo**

- [ ] **Step 4: CSS escopado em `.app[data-perfil='familia']`**, sem tocar nas regras do Casal:
  - **Destaque palquinho:** o `.hero` troca o arco por `border-radius: 16px`. A franja de festa no alto vem de `::before`, em bordô `#7a1c2a`, com semicírculos repetidos e um filete de `var(--latao-polido)` em cima. As cortinas listradas laterais usam `repeating-linear-gradient(90deg, #5a1220 0 6px, #7a1c2a 6px 12px)`, com borda inferior interna arredondada. Elas medem no máximo 7% da largura e nunca mais de 32px, para não cobrir o título em 375px.
  - **Duplo filete:** o `::after` atual do duplo filete continua.
  - **Estrelas:** `radial-gradient`s pequenos em `--latao-claro`, com opacidade ~.5, num fundo fixo da página do Família. Estáticas.
  - **Arredondamento:** pôsteres `border-radius: 14px`, pílulas de gênero `14px`, com fundo `--superficie-2` e ícone em `--latao` (no chip ativo o ícone herda `--veludo`).
  - **Ícones:** 15px, com espaço de 6px até o texto.

- [ ] **Step 5: Build, testes e conferência visual**

Run: `npm run build && npm test`
Expected: PASS

Conferir no navegador (headless Chrome com a API simulada, como na rodada anterior) em 375px e 1280px:
- Família com o palco e as estrelas;
- título do destaque legível entre as cortinas;
- ícones na barra;
- Casal idêntico ao de antes.

- [ ] **Step 6: Commit**

```bash
git add src
git commit -m "style: palquinho, estrelas e gêneros com desenhos no perfil Família"
```

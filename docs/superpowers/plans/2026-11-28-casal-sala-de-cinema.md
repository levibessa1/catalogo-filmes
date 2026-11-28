# Casal: a sala de cinema, letreiro e faixa superior — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Faixa superior numa linha sem cumprimento (os dois perfis), letreiro clássico com frase de cinema (só Casal), e o destaque do Casal como uma sala de cinema com telão moderno e o "projetor aquecendo" enquanto carrega.

**Architecture:**
- **Faixa superior:** o `Header` passa a ter uma linha só e um `<h1>` visualmente oculto.
- **Letreiro:** é um componente próprio (`Marquee`) que lê de `src/quotes.ts`.
- **Altura do cabeçalho:** é medida por um hook (`useCssHeightVar`), que atualiza `--topbar-h`. O mesmo hook mede a barra de gêneros em `--genre-bar-h`.
- **Hero do Casal:** usa uma variante "sala", com `<img>` dentro do telão e um estado de carregamento ligado ao `onLoad` da imagem.
- **Detalhes no Casal:** usam o mesmo telão.
- **Estilos:** tudo que é do Casal fica escopado em `.app[data-perfil='casal']`.

**Tech Stack:** React 18 + TypeScript, Vite, Vitest + Testing Library (jsdom).

**Spec:** `docs/superpowers/specs/2026-11-28-casal-sala-de-cinema-design.md`. O modelo visual aprovado é `.superpowers/brainstorm/9064-1795883869/content/casal-cinema-v2.html`.

## Global Constraints

- Sai o cumprimento ("Bom dia/Boa tarde/Boa noite"). `src/greeting.ts` e o teste dele são removidos. Entra `<h1 class="sr-only">Catálogo de Filmes</h1>`.
- **Faixa superior:** numa linha, centralizada na vertical. À esquerda ficam "Só os nossos" e "Filtros", à direita o seletor de perfil e a engrenagem. Os nomes acessíveis atuais não mudam.
- **Letreiro:**
  - Aparece **só no Casal**.
  - No computador (≥ 900px), fica no centro da linha. Abaixo disso, vai numa segunda linha com a largura toda.
  - Quadro marfim quente, letras bordô maiúsculas, moldura escura com filete de latão e autor numa linha menor.
  - A frase fica parada, sem rolar, com até 2 linhas.
- **Frases** (texto e autor exatos), uma sorteada a cada carregamento do app:
  1. "O cinema é a verdade 24 vezes por segundo." (Jean-Luc Godard)
  2. "O drama é a vida com as partes chatas cortadas." (Alfred Hitchcock)
  3. "Um filme é, ou deveria ser, mais como música do que como ficção." (Stanley Kubrick)
  4. "Os filmes são uma máquina de gerar empatia." (Roger Ebert)
  5. "Cinema é uma questão do que está dentro do quadro e do que fica fora." (Martin Scorsese)
  6. "Nenhuma arte chega tão direto às emoções quanto o cinema." (Ingmar Bergman, adaptada)
- **Sala (só Casal):**
  - **Telão:** moderno, 2,39:1, plano, raio ~4px, moldura preta fina, com a imagem do filme preenchendo e o título sobre a parte de baixo.
  - **Luz:** facho fraco do projetor e reflexo quente embaixo.
  - **Abaixo do telão:** os dados, depois os botões.
  - **Poltronas:** uma fileira baixa e discreta no pé.
- **Projetor aquecendo:**
  - **Enquanto não há filme ou a imagem não carregou:** tela apagada, luz amarela pulsando (~1,6s por ciclo) e o texto "Preparando a sessão…" (`role="status"`).
  - **Ao carregar:** a imagem acende em ~1,2s.
  - **Imagem já em cache:** não pode haver atraso extra.
  - **Movimento reduzido:** luz parada, sem transição.
- **Detalhes no Casal:** o telão no topo aquece até a imagem carregar. O fundo do painel escurece.
- **Película e parede (só Casal):** só a fileira `top` ("Os mais bem avaliados") vira película. Nas laterais da página, uma faixa de ≈ 8px com listras bordô e latão.
- **Família:** não ganha letreiro, sala, película nem parede. Só perde o cumprimento.
- **Cores e fontes:** usar os tokens existentes. A fonte do letreiro vem do Google Fonts: condensada, estilo letras de encaixe (sugestão: "Oswald" 600 ou "Bebas Neue").
- Sem mudanças em `netlify/`.

## Review Focus

1. Com o letreiro em duas linhas no celular, a barra de gêneros grudada fica logo abaixo do cabeçalho, sem ficar escondida nem deixar buraco. Isso vale para os dois perfis e ao trocar de perfil (testado na Task 1: o hook escreve a altura medida).
2. Se o filme do destaque não tem imagem nenhuma (sem backdrop e sem pôster), o "Preparando a sessão…" não pode ficar para sempre: mostra a tela escura com o título (teste na Task 2).
3. Em "Outra sugestão", o aquecimento volta e some quando a nova imagem carrega (teste na Task 2).
4. Nos detalhes do Casal, se a busca falhar, o aquecimento para e mostra o que houver do cartão (teste na Task 2).
5. A frase sorteada não muda a cada re-render, só a cada carregamento do app (teste na Task 1).

---

### Task 1: Faixa superior numa linha, letreiro do Casal e altura medida do cabeçalho

**Files:**
- Create: `src/quotes.ts`, `src/quotes.test.ts`, `src/components/Marquee.tsx`, `src/useCssHeightVar.ts`
- Modify: `src/components/Header.tsx`, `src/components/GenreBar.tsx`, `src/App.tsx`, `src/styles.css`, `index.html` (fonte), `src/App.test.tsx`
- Delete: `src/greeting.ts`, `src/greeting.test.ts`

**Interfaces:**
- Produces:
  - `src/quotes.ts`: `export interface Quote { text: string; author: string }`, `export const QUOTES: Quote[]` (as 6 da seção de constraints, na ordem) e `export function pickQuote(rand?: () => number): Quote`.
  - `Marquee({ quote }: { quote: Quote })` renderiza `<figure className="marquee" aria-label="Letreiro">` com `<blockquote>` e `<figcaption>`.
  - `useCssHeightVar(ref: RefObject<HTMLElement>, name: string): void` mede `ref` com `ResizeObserver` (e uma vez na montagem) e escreve `${height}px` em `document.documentElement.style` na variável `name`. Sem `ResizeObserver`, faz só a medição inicial.
  - `Header` ganha a prop `quote: Quote | null`. O letreiro aparece quando `filters.mode === 'casal' && quote`.

- [ ] **Step 1: Testes que falham**

`src/quotes.test.ts`:
```ts
it('tem as 6 frases com autor', () => {
  expect(QUOTES).toHaveLength(6);
  expect(QUOTES[0]).toEqual({ text: 'O cinema é a verdade 24 vezes por segundo.', author: 'Jean-Luc Godard' });
  expect(QUOTES[5].author).toBe('Ingmar Bergman, adaptada');
});
it('pickQuote usa o sorteio', () => {
  expect(pickQuote(() => 0)).toBe(QUOTES[0]);
  expect(pickQuote(() => 0.999)).toBe(QUOTES[5]);
});
```
`src/App.test.tsx`: substituir o teste do cumprimento por:
```ts
test('sem cumprimento: título oculto "Catálogo de Filmes"; hero mantém "Sugestão para hoje"', async () => {
  await enter();
  expect(screen.getByRole('heading', { level: 1, name: 'Catálogo de Filmes' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: /^(Bom dia|Boa tarde|Boa noite)$/ })).not.toBeInTheDocument();
});
test('letreiro só no Casal, com uma das frases', async () => {
  await enter('Família');
  expect(screen.queryByRole('figure', { name: 'Letreiro' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Trocar perfil/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Casal' }));
  const sign = await screen.findByRole('figure', { name: 'Letreiro' });
  expect(QUOTES.some((q) => sign.textContent?.includes(q.text) && sign.textContent?.includes(q.author))).toBe(true);
});
test('a frase não muda entre trocas de perfil', async () => {
  await enter('Casal');
  const first = (await screen.findByRole('figure', { name: 'Letreiro' })).textContent;
  fireEvent.click(screen.getByRole('button', { name: /Só os nossos/ }));
  expect(screen.getByRole('figure', { name: 'Letreiro' }).textContent).toBe(first);
});
test('a altura do cabeçalho vai para --topbar-h', async () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ height: 150 } as DOMRect);
  await enter('Casal');
  await waitFor(() => expect(document.documentElement.style.getPropertyValue('--topbar-h')).toBe('150px'));
});
```
Se o teste "sugestão para hoje" antigo verificava o cumprimento, mantenha só a parte do hero.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/quotes.test.ts src/App.test.tsx`
Expected: FAIL nos testes novos

- [ ] **Step 3: Implementar**

- **Frase:** o `App` sorteia uma vez com `useState(() => pickQuote())` e passa ao `Header`.
- **Header:**
  - um `<div className="topbar-row">` com, nesta ordem: grupo esquerdo (os dois botões de filtro, só quando `showFilters`), `Marquee` (Casal) e grupo direito (perfil e engrenagem);
  - `<h1 className="sr-only">`;
  - `useCssHeightVar(headerRef, '--topbar-h')`.
- **GenreBar:** `useCssHeightVar(navRef, '--genre-bar-h')`.
- **App:**
  - `STUCK_CONTENT_TOP` dá lugar a um cálculo na hora do clique: altura de `.topbar` + altura de `.genre-bar` (via `getBoundingClientRect`).
  - O `scroll-margin-top` de `.genre-content` passa a usar `calc(var(--topbar-h) + var(--genre-bar-h, 64px))`.
- **CSS:**
  - remover o `106px` fixo e manter um valor inicial de reserva em `:root`;
  - `.sr-only` padrão;
  - layout da linha;
  - `.marquee` escopado no Casal, com a quebra para a segunda linha abaixo de 900px.
- **index.html:** acrescentar a fonte do letreiro à URL atual do Google Fonts.

- [ ] **Step 4: Rodar tudo**

Run: `npm test && npx tsc --noEmit`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add -A src index.html
git commit -m "feat: faixa superior numa linha, letreiro com frase de cinema no Casal e altura medida do cabeçalho"
```

---

### Task 2: A sala do Casal — telão, projetor aquecendo, poltronas, película e parede

**Files:**
- Modify: `src/components/Hero.tsx`, `src/components/MovieDetailSheet.tsx`, `src/components/Row.tsx`, `src/App.tsx`, `src/styles.css`, `src/App.test.tsx`
- Create: `src/components/Screen.tsx`

**Interfaces:**
- Consumes: `data-perfil` no `.app` (existente).
- Produces:
  - `Screen({ src, title, loading }: { src: string | null; title?: string; loading: boolean })` é o telão.
    - Renderiza `<div className="tela" aria-busy={…}>` com `<img className="tela-img" alt="" src={src}>` quando há `src`.
    - Expõe o estado "aquecendo" enquanto `loading` for verdadeiro ou a imagem não tiver disparado `onLoad`/`onError`. Durante esse estado mostra `<span role="status">Preparando a sessão…</span>`.
    - Quando `src` é `null` e `loading` é falso, não aquece: mostra a tela escura com o título.
    - Se `src` mudar, volta a aquecer.
    - Uma imagem já completa (`img.complete` na montagem) não aquece.
  - O título (`<h2>`) e os dados continuam no DOM durante o aquecimento, só escondidos visualmente pelo CSS. Os testes procuram o título nesse estado.
  - `Hero` ganha a prop `variant: 'palco' | 'sala'`. `'sala'` usa `Screen` (com `loading={!movie}`), os dados e os botões abaixo, e `<div className="poltronas" aria-hidden>`. `'palco'` mantém o comportamento atual, com a imagem de fundo via `style`. O `App` passa `'sala'` quando `filters.mode === 'casal'`.
  - `MovieDetailSheet` ganha a prop `variant`. Em `'sala'`, o `.detail-hero` vira `Screen` com `loading={!detail && !failed}`.
  - `Row`: a seção ganha a classe `row pelicula` quando `def.key === 'top'`. O CSS só aplica a película no Casal.

- [ ] **Step 1: Testes que falham (`src/App.test.tsx`)**

```ts
test('Casal: destaque aquece até a imagem carregar', async () => {
  await enter('Casal');
  const hero = await screen.findByRole('region', { name: 'Destaque' });
  expect(within(hero).getByRole('status')).toHaveTextContent('Preparando a sessão…');
  const img = await waitFor(() => { const i = hero.querySelector('img.tela-img'); expect(i).not.toBeNull(); return i!; });
  fireEvent.load(img);
  await waitFor(() => expect(within(hero).queryByRole('status')).not.toBeInTheDocument());
  expect(within(hero).getByRole('heading', { name: /Divertida Mente 2|Paddington 2/ })).toBeInTheDocument();
});
test('Casal: filme sem imagem nenhuma não fica aquecendo', async () => {
  byGenre[''] = { results: [card({ id: 41, title: 'Sem Imagem', posterPath: null, backdropPath: null })] };
  await enter('Casal');
  const hero = await screen.findByRole('region', { name: 'Destaque' });
  await within(hero).findByRole('heading', { name: 'Sem Imagem' });
  expect(within(hero).queryByRole('status')).not.toBeInTheDocument();
});
test('Casal: Outra sugestão volta a aquecer', async () => {
  await enter('Casal');
  const hero = await screen.findByRole('region', { name: 'Destaque' });
  fireEvent.load(await waitFor(() => hero.querySelector('img.tela-img')!));
  await waitFor(() => expect(within(hero).queryByRole('status')).not.toBeInTheDocument());
  const before = within(hero).getByRole('heading').textContent;
  // Math.random também sorteia a frase e o destaque inicial: escolha o próximo valor para cair no OUTRO filme do TOP (2 filmes)
  vi.spyOn(Math, 'random').mockReturnValue(before === 'Divertida Mente 2' ? 0.99 : 0);
  fireEvent.click(within(hero).getByRole('button', { name: /Outra sugestão/ }));
  await waitFor(() => expect(within(hero).getByRole('heading').textContent).not.toBe(before));
  expect(within(hero).getByRole('status')).toBeInTheDocument();
});
test('Casal: detalhes param de aquecer quando a busca falha', async () => {
  await enter('Casal');
  const top = await screen.findByRole('region', { name: 'Os mais bem avaliados' });
  fireEvent.click(await within(top).findByRole('button', { name: /Divertida Mente 2/ }));
  const sheet = await screen.findByRole('dialog');
  await within(sheet).findByText('Não deu para carregar os detalhes.');
  const img = sheet.querySelector('img.tela-img');
  if (img) fireEvent.error(img);
  await waitFor(() => expect(within(sheet).queryByRole('status')).not.toBeInTheDocument());
});
test('Família continua com o destaque antigo, sem telão', async () => {
  await enter('Família');
  const hero = await screen.findByRole('region', { name: 'Destaque' });
  expect(hero.querySelector('.tela')).toBeNull();
});
test('película só na fileira dos mais bem avaliados', async () => {
  await enter('Casal');
  expect(await screen.findByRole('region', { name: 'Os mais bem avaliados' })).toHaveClass('pelicula');
});
```
Confira os testes existentes do Hero (ex.: "sem backdrop usa o pôster" no Família via `style`). Eles devem continuar passando no Família. Se algum rodar no Casal, ajuste para a variante sala.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/App.test.tsx`
Expected: FAIL nos testes novos

- [ ] **Step 3: Implementar `Screen`, as variantes e a classe `pelicula`**

A imagem do telão usa `img(backdrop, 'w1280') ?? img(poster, 'w780'/'w500')`, a mesma regra de hoje.

- [ ] **Step 4: CSS escopado em `.app[data-perfil='casal']`**, seguindo `casal-cinema-v2.html`:
  - **Sala:** o `.hero` vira a sala (fundo `#22090f → #170609`, cantos de 14px, filete de latão de 1px).
  - **Facho:** `conic-gradient` fraco em `rgba(255,214,140,…)`, a partir de baixo e atrás.
  - **Telão:** `.tela` em 2,39:1, com o reflexo quente por `box-shadow`.
  - **Aquecimento:** `.tela[aria-busy='true']`, com o brilho radial amarelo e a animação `aquece` de 1,6s alternada.
  - **Revelação:** `.tela-img` com a animação `acende` de 1,2s quando deixa de estar ocupada. Sem atraso se já estiver completa.
  - **Poltronas:** `.poltronas` em SVG embutido com 18px de altura, quase da cor do fundo e filete de latão a 0,22.
  - **Película:** `.row.pelicula .row-track` com os furinhos em latão a 0,36 sobre `#120406` e pôsteres de 3px.
  - **Parede:** listras laterais de 8px num pseudo-elemento fixo do `.app`.
  - **Detalhes:** o backdrop do painel escurece, e o `.detail-hero` do Casal usa `Screen`.
  - **Movimento reduzido:** sem `aquece` e sem `acende` com `prefers-reduced-motion`.

- [ ] **Step 5: Build, testes e conferência visual**

Run: `npm run build && npm test`
Expected: PASS

Conferir no navegador (headless Chrome, API simulada com imagens reais de exemplo se possível, sem commitar o mock), em 375px e 1280px:
- letreiro no Casal (uma linha no computador, segunda linha no celular);
- barra de gêneros grudando certo nos dois perfis;
- telão aquecendo e depois acendendo;
- película e parede;
- Família sem nada disso.

- [ ] **Step 6: Commit**

```bash
git add -A src
git commit -m "style: sala de cinema no Casal com telão, projetor aquecendo, poltronas, película e parede"
```

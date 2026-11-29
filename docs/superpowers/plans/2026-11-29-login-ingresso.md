# Login como ingresso premium — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transformar a tela de login num ingresso de papel premium, iluminado pela lanterna do lanterninha, com brilho de carta especial no título e o canhoto rasgando quando o login dá certo.

**Architecture:** O `LoginScreen` é reescrito em HTML + CSS do próprio app (`src/styles.css`). Funções puras de texto (data, hora, número de série, mensagens de erro) ficam em `src/ticket.ts`. Um hook pequeno, `useLanterna`, passa a posição do mouse para variáveis CSS, que movem a luz e o brilho. O servidor de login passa a marcar a recusa de credenciais com `code: 'credentials'`.

**Tech Stack:** React 18, TypeScript, Vite, Vitest + Testing Library (jsdom), funções Netlify.

**Spec:** `docs/superpowers/specs/2026-11-29-login-ingresso-design.md`

**Modelo visual (fonte dos valores de CSS):** `.superpowers/brainstorm/5972-1795982866/content/ingresso-brilho.html`. Fica fora do git, então leia-o direto do disco.

## Global Constraints

- Branch: `feat/login-ingresso`. Sem dependências novas.
- **Textos exatos:**
  - "ATIVE SEU INGRESSO" (no HTML como "Ative seu ingresso", em maiúsculas pelo CSS);
  - "Catálogo de Filmes" (`h1`);
  - "Poltrona" / "C";
  - "E-mail", "Senha";
  - "Entrar na sala", e "Rasgando o canhoto…" enquanto envia;
  - "Valor: 1 pipoca", "Fila: nenhuma";
  - "Catálogo de Filmes · Admite um ·", repetido.
- **Cores:**
  - vermelho de "Ative seu ingresso" e do número de série: `#9b1b2e`;
  - rótulos E-mail/Senha: `#6a1322`, Oswald, maiúsculas, 11px.
- **Tamanho do ingresso:** largura `min(300px, 100%)`. Cabe em 320px com gutter de 16px, sem rolagem horizontal.
- **Campos:** texto em Courier Prime, **16px**. Campos e botão com altura mínima de **44px**.
- **Lanterna:**
  - raio de ~220px, opacidade de 0,16 no centro;
  - fica atrás do ingresso;
  - sem mouse na janela, cai para 55%.
- **Animações:**
  - reflexo no celular: a cada ~7s;
  - rasgo: menos de 1s (animação de 700ms; espera máxima de 900ms).
- **Fontes:** Courier Prime entra no link do Google Fonts que já está no `index.html`.

## Review Focus

1. **Preenchimento automático do Chrome** pinta os campos. Eles devem continuar com cara de papel (cor de fundo transparente sobre o creme). Conferir à mão na Task 5.
2. **E-mail comprido** (ex.: 40 caracteres) não pode quebrar a largura do ingresso. O campo rola por dentro. Conferir à mão em 320px na Task 5.
3. **Enter de novo durante o rasgo** não pode disparar um segundo login. Teste `depois do sucesso o botão continua desabilitado e não há segundo POST`, na Task 3.
4. **Hora virando o minuto** com a tela aberta deve atualizar. Teste `a hora do ingresso avança na virada do minuto`, na Task 3.
5. **`401` do Netlify (HTML, sem JSON)** não pode virar "Ingresso não reconhecido". Teste na Task 2 (`loginMessage`) e na Task 3 (tela).

---

### Task 1: Servidor marca recusa de credenciais

**Files:**
- Modify: `netlify/functions/login.mts:31`
- Test: `netlify/tests/auth.test.ts:65-72`

**Interfaces:**
- Produces: a resposta `401` de `/api/login` para credenciais inválidas tem o corpo `{ error: 'E-mail ou senha incorretos', code: 'credentials' }`. `ApiError.code` já carrega esse valor, por `src/api.ts:30`.

- [ ] **Step 1: Ajustar o teste existente**

```ts
expect(await wrong.json()).toEqual({ error: 'E-mail ou senha incorretos', code: 'credentials' });
expect(await unknown.json()).toEqual({ error: 'E-mail ou senha incorretos', code: 'credentials' });
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run netlify/tests/auth.test.ts`
Expected: FAIL no teste "senha errada e e-mail inexistente → 401…"

- [ ] **Step 3: Incluir `code: 'credentials'` no `reply(..., 401)` de `login.mts`**

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run netlify/tests/auth.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add netlify/functions/login.mts netlify/tests/auth.test.ts
git commit -m "feat: login marca recusa de credenciais com code 'credentials'"
```

---

### Task 2: Textos do ingresso (`src/ticket.ts`)

**Files:**
- Create: `src/ticket.ts`
- Test: `src/ticket.test.ts`

**Interfaces:**
- Produces:
  - `ticketDate(d: Date): string`. Exemplo: domingo, 29/11 → `"Dom 29/11"`. Dias: `Dom Seg Ter Qua Qui Sex Sáb`.
  - `ticketTime(d: Date): string`. Formato `"hh:mm"`, 24h, com zero à esquerda.
  - `ticketSerial(random: () => number = Math.random): string`. Formato `"Nº " + 6 dígitos`, de `Math.floor(random() * 1_000_000)` com zeros à esquerda.
  - `loginMessage(e: unknown): string`. Substitui `messageFor` de `LoginScreen.tsx`.

- [ ] **Step 1: Escrever os testes**

```ts
test('ticketDate', () => {
  expect(ticketDate(new Date(2026, 10, 29, 21, 14))).toBe('Dom 29/11');
  expect(ticketDate(new Date(2026, 0, 3))).toBe('Sáb 03/01');
});
test('ticketTime', () => {
  expect(ticketTime(new Date(2026, 10, 29, 9, 5))).toBe('09:05');
  expect(ticketTime(new Date(2026, 10, 29, 21, 14))).toBe('21:14');
});
test('ticketSerial', () => {
  expect(ticketSerial(() => 0.000291)).toBe('Nº 000291');
  expect(ticketSerial(() => 0.9999999)).toBe('Nº 999999');
});
test.each([
  [new ApiError('x', 401, 'credentials'), 'Ingresso não reconhecido. Confira e tente de novo.'],
  [new ApiError('Erro 401', 401, null), 'Não deu para entrar. Tente de novo.'],
  [new ApiError('x', 429), 'Bilheteria fechada por alguns minutos.'],
  [new ApiError('x', 502), 'Não deu para entrar agora. Tente de novo em instantes.'],
  [new ApiError('x', 503), 'O login ainda não foi configurado no servidor.'],
  [new ApiError('x', null), 'Sem conexão. Tente de novo.'],
  [new ApiError('x', 500), 'Não deu para entrar. Tente de novo.'],
  [new Error('qualquer'), 'Não deu para entrar. Tente de novo.'],
])('loginMessage %#', (e, msg) => expect(loginMessage(e)).toBe(msg));
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/ticket.test.ts`
Expected: FAIL (o módulo `./ticket` ainda não existe)

- [ ] **Step 3: Implementar as quatro funções em `src/ticket.ts`**

Data e hora usam os getters locais de `Date`. `loginMessage` mapeia exatamente a tabela do teste: "Ingresso não reconhecido…" só com `status === 401 && code === 'credentials'`.

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/ticket.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/ticket.ts src/ticket.test.ts
git commit -m "feat: textos do ingresso (data, hora, série e mensagens)"
```

---

### Task 3: `LoginScreen` vira o ingresso (marcação e comportamento)

**Files:**
- Modify: `src/components/LoginScreen.tsx` (reescrita)
- Test: `src/AuthGate.test.tsx`

**Interfaces:**
- Consumes: `ticketDate`, `ticketTime`, `ticketSerial`, `loginMessage` (Task 2).
- Produces: a assinatura não muda. É `LoginScreen({ notice, onSuccess })`, e o `AuthGate` fica como está.
- **Estrutura e classes que a Task 4 estiliza:**

```text
main.gate.entrada
  div.entrada-luz [aria-hidden]
  div.ingresso [data-state="" | "rasgando"]
    div.ingresso-parte.ingresso-topo
      span.ingresso-canto ×2 [aria-hidden]
      p.ingresso-adm                     "Ative seu ingresso"
      h1.ingresso-nome                   "Catálogo <span>de Filmes</span>"  (nome acessível exato: "Catálogo de Filmes")
      dl.ingresso-dados                  Data / Poltrona / Hora (dt + dd)
    div.ingresso-picote [aria-hidden]
    form.ingresso-parte.ingresso-corpo   (method="post")
      p[role=status]                     aviso, quando houver e não houver erro
      label.ingresso-campo "E-mail" + input type=email
      div.ingresso-campo: label[for] "Senha" + .password-wrap (input + .password-toggle, como hoje)
      p[role=alert]                      erro, quando houver
      button.ingresso-carimbo[type=submit]   "Entrar na sala" | "Rasgando o canhoto…"
      div.ingresso-rodape: span "Valor: 1 pipoca" / span "Fila: nenhuma" / span.ingresso-serie[aria-hidden]
      p.ingresso-micro [aria-hidden]
      span.ingresso-canto ×2 [aria-hidden]
```

O ingresso tem **duas partes** (`.ingresso-topo` e `.ingresso-corpo`). Assim o corpo pode cair sozinho no rasgo, sem ser cortado pela máscara do topo.

- **Fluxo de sucesso:**
  1. Depois de `login()` resolver, `data-state="rasgando"`, e `sending` continua `true`.
  2. Se `window.matchMedia?.('(prefers-reduced-motion: no-preference)')?.matches` **não** for `true`, chama `onSuccess()` na hora. É o que acontece no jsdom e com reduzir movimento ligado.
  3. Senão, chama `onSuccess()` no `animationend` de `.ingresso-corpo`, ou depois de 900ms, o que vier primeiro, uma vez só.
- **Hora:** um estado `now` atualizado por um `setTimeout` até a próxima virada de minuto, seguido de `setInterval(60_000)`. Limpar tudo ao desmontar.
- **Série:** `useState(() => ticketSerial())`.

- [ ] **Step 1: Atualizar os testes de `src/AuthGate.test.tsx`**

  - **Botão:** o helper `submit` e o teste "botão Entrar…" passam a usar `{ name: 'Entrar na sala' }`.
  - **Recusa:** o mock de recusa responde `Response.json({ error: 'E-mail ou senha incorretos', code: 'credentials' }, { status: 401 })`. O teste "recusa avisa…" espera `'Ingresso não reconhecido. Confira e tente de novo.'`.
  - **Tabela `test.each` de erros:** `429` → `'Bilheteria fechada por alguns minutos.'`. Entra a linha nova `[401, 'Não deu para entrar. Tente de novo.']` (o `loginStatus` responde `'x'`, sem JSON, como o Netlify).
  - **Testes novos:**

```tsx
test('ingresso: título, dados e enfeites escondidos do leitor de tela', async () => {
  vi.setSystemTime(new Date(2026, 10, 29, 21, 14));
  const { container } = mount();
  await field();
  expect(screen.getByRole('heading', { level: 1, name: 'Catálogo de Filmes' })).toBeInTheDocument();
  expect(screen.getByText('Ative seu ingresso')).toBeInTheDocument();
  expect(screen.getByText('Dom 29/11')).toBeInTheDocument();
  expect(screen.getByText('21:14')).toBeInTheDocument();
  expect(screen.getByText('Valor: 1 pipoca')).toBeInTheDocument();
  expect(container.querySelector('.ingresso-serie')).toHaveAttribute('aria-hidden', 'true');
  expect(container.querySelector('.ingresso-serie')!.textContent).toMatch(/^Nº \d{6}$/);
  vi.useRealTimers();
});

test('a hora do ingresso avança na virada do minuto', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date(2026, 10, 29, 21, 14, 50));
  mount();
  await field();
  expect(screen.getByText('21:14')).toBeInTheDocument();
  await act(async () => { vi.advanceTimersByTime(11_000); });
  expect(screen.getByText('21:15')).toBeInTheDocument();
  vi.useRealTimers();
});

test('enviando, o botão diz "Rasgando o canhoto…"', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
    new URL(String(input), 'http://localhost').pathname === '/api/login' ? new Promise<Response>(() => {}) : real(input, init),
  ) as typeof fetch;
  mount();
  await submit(PASSWORD);
  expect(screen.getByRole('button', { name: 'Rasgando o canhoto…' })).toBeDisabled();
});

test('depois do sucesso o botão continua desabilitado e não há segundo POST', async () => {
  // matchMedia com no-preference = true, para o rasgo esperar a animação
  window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as never;
  const { container } = mount();
  await submit(PASSWORD);
  await waitFor(() => expect(container.querySelector('.ingresso')).toHaveAttribute('data-state', 'rasgando'));
  fireEvent.submit(container.querySelector('form')!);
  expect(sent.filter((s) => s.path === '/api/login')).toHaveLength(1);
  expect(screen.queryByText('Quem vai assistir hoje?')).not.toBeInTheDocument();
  fireEvent.animationEnd(container.querySelector('.ingresso-corpo')!);
  await profiles();
  // @ts-expect-error limpeza do mock
  delete window.matchMedia;
});

test('rasgo sem animationend: perfis aparecem em até 900ms', async () => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as never;
  mount();
  await submit(PASSWORD);
  await profiles(); // findBy espera até 1000ms
  // @ts-expect-error limpeza do mock
  delete window.matchMedia;
});

test('aviso de sessão aparece dentro do ingresso', async () => {
  // mesmo arranjo do teste "conferência da sessão falhou": /api/session sem método responde 502
  const real = globalThis.fetch;
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) =>
    new URL(String(input), 'http://localhost').pathname === '/api/session' && !init?.method ? new Response('x', { status: 502 }) : real(input, init),
  ) as typeof fetch;
  const { container } = mount();
  await field();
  expect(container.querySelector('form.ingresso-corpo [role="status"]'))
    .toHaveTextContent('Não deu para conferir a sessão. Tente entrar de novo.');
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/AuthGate.test.tsx`
Expected: FAIL. Os testes procuram "Entrar na sala", os textos novos e `.ingresso`.

- [ ] **Step 3: Reescrever `LoginScreen.tsx` com a estrutura e o fluxo acima**

Apague `messageFor` e use `loginMessage`. Mantenha o foco inicial no e-mail, a limpeza da senha com foco nela depois do erro e todos os atributos dos campos que existem hoje (`autoComplete`, `autoCapitalize`, `autoCorrect`, `spellCheck`).

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/AuthGate.test.tsx src/App.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/LoginScreen.tsx src/AuthGate.test.tsx
git commit -m "feat: login vira ingresso, com mensagens no tema e canhoto rasgando"
```

---

### Task 4: `useLanterna`, a luz e o brilho que seguem o mouse

**Files:**
- Create: `src/useLanterna.ts`
- Test: `src/useLanterna.test.tsx`
- Modify: `src/components/LoginScreen.tsx` (usar o hook no `main.entrada`)

**Interfaces:**
- Produces: `useLanterna(ref: RefObject<HTMLElement | null>): void`. Ele:
  1. só age se `window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches === true`;
  2. ouve `pointermove` em `window` e, no máximo uma vez por quadro (`requestAnimationFrame`), grava em `ref.current.style`:
     - `--luz-x: ${clientX}px`;
     - `--luz-y: ${clientY}px`;
     - `--brilho: ${(100 - clientX / innerWidth * 100).toFixed(1)}%`;
  3. marca `data-lanterna="ativa"` no elemento a cada movimento;
  4. remove `data-lanterna` quando o ponteiro sai da janela (`mouseout` em `document` com `relatedTarget === null`);
  5. limpa ouvintes e o rAF pendente ao desmontar.

- [ ] **Step 1: Escrever os testes**

```tsx
// @vitest-environment jsdom
function Box() { const r = useRef<HTMLDivElement>(null); useLanterna(r); return <div data-testid="b" ref={r} />; }
beforeEach(() => { vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { cb(0); return 1; }); window.innerWidth = 1000; });
afterEach(() => { vi.unstubAllGlobals(); });

test('com mouse: grava posição, brilho e marca ativa', () => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as never;
  render(<Box />);
  fireEvent.pointerMove(window, { clientX: 250, clientY: 120 });
  const b = screen.getByTestId('b');
  expect(b.style.getPropertyValue('--luz-x')).toBe('250px');
  expect(b.style.getPropertyValue('--luz-y')).toBe('120px');
  expect(b.style.getPropertyValue('--brilho')).toBe('75.0%');
  expect(b).toHaveAttribute('data-lanterna', 'ativa');
  fireEvent.mouseOut(document, { relatedTarget: null });
  expect(b).not.toHaveAttribute('data-lanterna');
});

test('sem mouse (celular): não faz nada', () => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as never;
  render(<Box />);
  fireEvent.pointerMove(window, { clientX: 250, clientY: 120 });
  expect(screen.getByTestId('b').style.getPropertyValue('--luz-x')).toBe('');
});
```

Se o jsdom não repassar `clientX` em `pointerMove`, use `fireEvent(window, new MouseEvent('pointermove', { clientX: 250, clientY: 120 }))`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/useLanterna.test.tsx`
Expected: FAIL (o módulo ainda não existe)

- [ ] **Step 3: Implementar `useLanterna` e chamá-lo no `LoginScreen` com a ref do `main.entrada`**

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/useLanterna.test.tsx src/AuthGate.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/useLanterna.ts src/useLanterna.test.tsx src/components/LoginScreen.tsx
git commit -m "feat: lanterna e brilho do título acompanham o mouse"
```

---

### Task 5: Estilo do ingresso (CSS e fonte)

**Files:**
- Modify: `src/styles.css`. A seção `/* ---------- Login ---------- */` (linhas 71-77) é substituída. `.password-wrap` e `.password-toggle` ficam, ajustados ao papel.
- Modify: `index.html:13`. Acrescentar `&family=Courier+Prime` ao link do Google Fonts.

**Interfaces:**
- Consumes: a estrutura e as classes da Task 3; `--luz-x`, `--luz-y`, `--brilho` e `[data-lanterna='ativa']` da Task 4.

Copie os valores do modelo `ingresso-brilho.html`, com estas adaptações:

- **Lanterna:**
  - `.entrada-luz` é `position: fixed; inset: 0; z-index: 0`, com `radial-gradient(circle 220px at var(--luz-x, 50%) var(--luz-y, 45%), rgba(255,196,92,.16) 0%, rgba(255,176,70,.072) 40%, transparent 72%)`;
  - opacidade `.55` quando `main.entrada` não tem `[data-lanterna='ativa']`, e `1` quando tem.
- **Contorno e meias-luas:**
  - o contorno dourado (`filter: drop-shadow` ×4 + sombra) fica no `.ingresso`;
  - as máscaras ficam em cada parte: o topo recorta as meias-luas nos cantos de baixo, e o corpo nos cantos de cima. Raio de 10px.
  - o `.ingresso-picote` fica entre as duas partes.
- **Brilho do título:**
  - registrar `@property --brilho { syntax: '<percentage>'; inherits: true; initial-value: 50%; }`;
  - as duas camadas do `.ingresso-nome` usam `background-position: var(--brilho) 0` e `background-size: 300% 100%`.
- **Reflexo no celular:** `@media (hover: none)` faz `.ingresso-nome` usar `animation: varredura 7s ease-in-out infinite`, com keyframes `0%, 60% { --brilho: 110% } 85%, 100% { --brilho: -10% }`.
- **Rasgo:** `.ingresso[data-state='rasgando'] .ingresso-corpo` usa `animation: canhoto-cai 700ms cubic-bezier(.5, 0, .75, 0) forwards`, que vai de `translateY(0) rotate(0)` para `translateY(110vh) rotate(8deg)`, com `opacity` caindo no fim.
- **Campos:**
  - `.ingresso-campo input` tem `min-height: 44px`, `font: 16px 'Courier Prime', monospace`, fundo transparente e só a borda de baixo;
  - `:focus-visible` com a borda bordô mais grossa e fundo `rgba(106,19,34,.04)`;
  - `input:-webkit-autofill` com `-webkit-box-shadow: 0 0 0 40px #f4e8d0 inset` e `-webkit-text-fill-color: #3a1119`.
- **Botão carimbo:**
  - `.ingresso-carimbo` com `min-height: 46px`, `width: 100%`;
  - `:disabled` com `opacity: .55` (continua bordô, nada de marrom apagado).
- **Reduzir movimento:** a regra global (`styles.css:491-495`) já desliga a varredura e o rasgo. Não precisa de nada a mais.

- [ ] **Step 1: Escrever o CSS e atualizar a fonte**

- [ ] **Step 2: Rodar os testes e o build**

Run: `npm test && npm run build`
Expected: todos os testes passam e o build termina sem erro.

- [ ] **Step 3: Conferir no navegador**

Rodar `npm run dev:vite` e abrir `/` sem sessão. Conferir:

  - **(a) Computador, 1280px:**
    - a luz segue o mouse e cai para 55% ao sair da janela;
    - o reflexo corre no título;
    - o login certo rasga o corpo e leva à escolha de perfil.
  - **(b) 320px, no modo celular do DevTools:**
    - sem rolagem horizontal;
    - a luz fica parada;
    - o reflexo passa a cada ~7s.
  - **(c) Preenchimento automático do Chrome:** o campo continua creme.
  - **(d) E-mail de 40 caracteres:** rola dentro do campo, sem quebrar a largura.
  - **(e) "Reduzir movimento" emulado no DevTools:** o título fica parado e o login vai direto para os perfis.
  - **(f) Senha errada:** "Ingresso não reconhecido…", e nada rasga.

  Para testar o login localmente sem Supabase, use `npm run dev` se o ambiente tiver as variáveis configuradas. Senão, confira (a)-(e) pela parte visual e (f) pelos testes.

- [ ] **Step 4: Commit**

```bash
git add src/styles.css index.html
git commit -m "feat: visual do ingresso premium (papel, lanterna, brilho e rasgo)"
```

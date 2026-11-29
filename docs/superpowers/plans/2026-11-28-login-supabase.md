# Login por e-mail e favoritos por usuário no Supabase — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar a senha única do site (`SITE_PASSWORD`) e o código da casa (`HOUSE_CODE`) por contas de usuário no Supabase Auth (login = e-mail). Uma só senha dá acesso a tudo, o usuário pode trocar essa senha com segurança, e cada usuário tem os próprios favoritos, guardados numa tabela do Supabase.

**Architecture:**
- **Servidor como intermediário (BFF):** o navegador nunca fala com o Supabase. As Netlify Functions chamam o Supabase Auth com a chave publicável e guardam os tokens da sessão em cookies `HttpOnly`.
- **`protect()`** valida o access token (JWT) em cada chamada, renova a sessão com o refresh token quando o JWT expira e entrega ao handler a sessão `{ user, accessToken }`.
- **Favoritos:** saem do Netlify Blobs e vão para a tabela `public.favoritos`. A função acessa a tabela **com o token do próprio usuário**, e o Row Level Security (RLS) do Postgres garante que cada um só lê e grava as próprias linhas. Mesmo um bug no código não vaza favoritos de outra pessoa.

**Tech Stack:** React 18 + TypeScript, Vite, Vitest + Testing Library, Netlify Functions, `@supabase/supabase-js` 2.x, Postgres do Supabase com RLS.

**Spec:** este plano (seção "Decisões"). O ponto de partida são os requisitos do usuário de 2026-11-28.

## Decisões

1. **Onde ficam usuários e senhas:** no Supabase Auth (`auth.users`), com hash bcrypt gerado pelo próprio Supabase. A senha nunca é gravada em texto puro, em tabela própria, no repositório, no `.env` nem no navegador.
2. **Login é o e-mail.** O cadastro público fica desligado no Supabase. Só entra quem for criado no painel.
3. **Uma senha para tudo:** quem tem sessão válida pode guardar e apagar os **próprios** favoritos. O `HOUSE_CODE`, o cabeçalho `X-House-Code`, o diálogo "Código da casa" e o `localStorage` do código deixam de existir.
4. **Favoritos por usuário:**
   - Ficam na tabela `public.favoritos`, com chave `(user_id, mode, movie_id)`.
   - Dentro da conta de cada usuário continuam separados por perfil (Família e Casal).
   - O limite de 200 vale por usuário e por perfil.
   - Apagar o usuário apaga os favoritos dele (`on delete cascade`).
5. **Sessão:** o access token fica no cookie `__Host-sessao` e o refresh token no cookie `__Host-renova`. Os dois são `HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=604800`. No `netlify dev` os nomes ficam sem o prefixo e sem `Secure`, como hoje. O `SESSION_SECRET` e o HMAC próprio deixam de existir.
6. **Troca de senha:** `POST /api/password` com a senha atual e a nova. O servidor confere a atual fazendo um login novo com ela e troca a senha nessa sessão recém-aberta. Isso atende o "Secure password change" do Supabase. Em seguida renova os cookies deste aparelho e encerra as sessões dos outros aparelhos (`signOut` com escopo `others`).
7. **Favoritos que já existem:** os de hoje, compartilhados no Netlify Blobs, são copiados uma vez para a conta `levidelmiro@gmail.com` (Task 9). Depois de conferida a cópia, o Blobs sai do projeto.
8. **"Esqueci a senha" por e-mail fica fora deste plano.** Ele exige um fluxo de link de recuperação e um SMTP próprio. Até lá, a senha pode ser redefinida no painel do Supabase.

## Global Constraints

- **Variáveis de ambiente:** `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY`, lidas só no servidor.
  - Renomear as `NEXT_PUBLIC_SUPABASE_*` atuais do `.env`, porque o Vite não usa esse prefixo e o nome sugere, sem motivo, que a chave vai para o navegador.
  - Remover `SITE_PASSWORD`, `SESSION_SECRET` e `HOUSE_CODE` do `.env`, do `.env.example`, do README e das variáveis do Netlify.
- **Nunca usar a `service_role` / secret key** no app, em script nem no repositório. Todo acesso à tabela usa o token do usuário e passa pelo RLS.
- **E-mail:** `trim()` e `toLowerCase()`, no máximo 254 caracteres e precisa conter `@`. Caso contrário → 400 "Informe e-mail e senha".
- **Senha recebida:** string não vazia de no máximo 200 caracteres. Caso contrário → 400.
- **Tamanho de senha:** toda senha (a criada no painel e a nova, na troca) tem de 8 a 72 caracteres (72 é o limite do bcrypt). Na troca, a nova também precisa ser diferente da atual.
- **Mensagem de login recusado:** sempre "E-mail ou senha incorretos". Nunca revelar se o e-mail existe.
- **Rate limit:** mantém `5 / 180 s por IP` no `/api/login`. O `/api/password` recebe o mesmo limite. O `/api/favorites` mantém `60 / 60 s`.
- **Login e troca de senha:** só aceitam `POST` com `Content-Type: application/json`. Outro método → 405, outro tipo → 415, como o login faz hoje.
- **Sessão expirada:** continua respondendo 401 com `{ code: 'session' }`. O `AuthGate` depende disso.
- **Senha atual errada na troca:** 401 com `code: 'current-password'`, nunca `'session'`, senão o app desloga o usuário.
- **Favoritos:** o `user_id` vem **sempre** da sessão no servidor, nunca da URL, do corpo nem de um cabeçalho do navegador.
- **Logs:** nenhum `console.*` com senha, token ou corpo de requisição.
- **Textos da interface:** em português, no tom dos textos atuais.

## Review Focus

1. **Isolamento entre usuários:** o usuário B lista, grava ou apaga o filme 10, que o usuário A favoritou. Os favoritos de A ficam intactos e invisíveis para B. Testado com o store em memória na Task 5 e com o RLS real na Task 10.
2. **Duas requisições paralelas com JWT vencido** (o app abre várias fileiras ao mesmo tempo) renovam a sessão juntas. As duas devem continuar logadas. Confiar no intervalo de reuso do refresh token do Supabase (10 s) e testar que `protect` define os cookies novos nas duas respostas.
3. **Refresh token revogado** (a senha foi trocada em outro aparelho): a próxima chamada responde 401 `session` e apaga os dois cookies, em vez de tentar renovar em loop.
4. **Supabase fora do ar ou lento** durante o login ou nos favoritos: responder 502 com uma mensagem própria. No login a mensagem é "Não deu para entrar agora", e não 401, para o usuário não achar que errou a senha.
5. **Senha nova igual à atual, ou fraca pela política do Supabase:** responder 400 com uma mensagem clara, sem trocar nada e sem encerrar as outras sessões.

---

### Task 0: Preparação (manual, feita pelo usuário com o agente)

Esta task não tem código. O agente executor confirma cada item com o usuário antes de seguir.

- [ ] **Step 1: Commitar o trabalho pendente.** O branch `feat/visual-premium-generos` tem o login por senha única ainda sem commit (`login.mts`, `session.mts`, `auth.ts`, `AuthGate.tsx`…). Peça ao usuário para commitar ou confirmar antes de mexer, porque este plano reescreve esses arquivos.
- [ ] **Step 2: Configurar o Supabase** (Dashboard → Authentication):
  - Em **Sign In / Providers**, deixar o Email ligado e desligar **Allow new users to sign up**.
  - Em **Password security** (ou **Policies**), definir o tamanho mínimo em 8, exigir letras e dígitos e ligar **Leaked password protection** se o plano permitir.
  - Ligar **Secure password change**.
- [ ] **Step 3: Criar o usuário inicial** em **Authentication → Users → Add user → Create new user**: e-mail `levidelmiro@gmail.com` e **Auto Confirm User** marcado. A senha é digitada pelo próprio usuário no painel. Ela nunca entra neste repositório, no chat nem em script.
- [ ] **Step 4: Ajustar o `.env`:** renomear para `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` e apagar `SITE_PASSWORD`, `SESSION_SECRET` e `HOUSE_CODE`. Atualizar o `.env.example` só com os nomes e repetir o ajuste nas variáveis do Netlify, marcando **Contains secret values**.
- [ ] **Step 5: Instalar a dependência:** `npm install @supabase/supabase-js@^2`. Confirmar com `npm test` que nada quebrou ainda.

### Task 1: Provedor de autenticação (Supabase + falso para testes)

**Files:**
- Create: `netlify/lib/auth-provider.ts`
- Test: `netlify/lib/auth-provider.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface Tokens { accessToken: string; refreshToken: string }
  export interface AuthUser { id: string; email: string }
  export interface Session { user: AuthUser; accessToken: string }
  export type ChangeResult = { status: 'ok'; tokens: Tokens } | { status: 'wrong-current' | 'weak' | 'same' };
  export interface AuthProvider {
    signIn(email: string, password: string): Promise<Tokens | null>;   // null = credenciais inválidas; lança em falha de rede/5xx
    verify(accessToken: string): Promise<AuthUser | null>;              // null = inválido ou expirado
    refresh(refreshToken: string): Promise<Tokens | null>;              // null = revogado ou inválido
    changePassword(email: string, current: string, next: string): Promise<ChangeResult>;
    signOut(accessToken: string, scope: 'local' | 'others'): Promise<void>;
  }
  export function getAuthProvider(): AuthProvider;
  export function setAuthProviderForTests(p: AuthProvider | null): void;
  export function memoryAuth(users: Record<string, string>): AuthProvider; // ids estáveis: 'u-' + e-mail
  export function authConfigured(): boolean; // SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY presentes
  export function supabaseFor(accessToken?: string): SupabaseClient; // client sem sessão persistida; com token, envia Authorization: Bearer
  ```

- [ ] **Step 1: Write the failing tests** do `memoryAuth`. Ele é o contrato que os outros testes usam.
  - `signIn('a@b.c','certa')` devolve tokens. Senha errada ou e-mail desconhecido → `null`.
  - `verify(accessToken)` → `{ id: 'u-a@b.c', email: 'a@b.c' }`. Token desconhecido → `null`.
  - `refresh(rt)` devolve tokens novos e o access antigo deixa de valer.
  - `changePassword('a@b.c','certa','nova-senha')` → `ok`. Depois disso, `signIn` com a antiga dá `null` e com a nova dá tokens.
  - `changePassword` com a atual errada → `wrong-current`. Nova igual à atual → `same`. Nova com menos de 8 caracteres → `weak`.
  - `signOut(at,'others')` revoga as outras sessões: o `refresh` delas → `null` e o `verify` → `null`. A sessão atual continua.
- [ ] **Step 2: Run** `npx vitest run netlify/lib/auth-provider.test.ts`. Expected: FAIL (módulo inexistente).
- [ ] **Step 3: Implement.**
  - **`supabaseFor(token?)`:** `createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: token ? { headers: { Authorization: `Bearer ${token}` } } : {} })`.
  - **`supabaseAuth()`:** criado a cada chamada de `getAuthProvider()`, como o `getFavoritesStore`.
  - **`verify`:** usa `auth.getClaims(token)` (`sub`, `email`).
  - **`refresh`:** usa `auth.refreshSession({ refresh_token })`.
  - **`changePassword`:** `signInWithPassword` com a senha atual e depois `updateUser({ password })` no mesmo client. Mapear o erro `weak_password` → `weak` e `same_password` → `same`.
  - **`signOut`:** `auth.admin.signOut(jwt, scope)`. É o endpoint `/logout` do próprio usuário e funciona com a chave publicável.
  - **Classificação de erros:** credenciais inválidas (`invalid_credentials`) → `null`. Qualquer outro erro → `throw`.
  - **`memoryAuth`:** guarda as senhas num `Map` e os tokens como `crypto.randomUUID()`.
- [ ] **Step 4: Run** o mesmo comando. Expected: PASS.
- [ ] **Step 5: Commit:** `git add netlify/lib/auth-provider.* package*.json && git commit -m "feat: provedor de autenticação Supabase com versão em memória para testes"`

### Task 2: Sessão em cookies e `protect()` com renovação

**Files:**
- Modify: `netlify/lib/auth.ts` (reescrever: sai o HMAC, entram os cookies de tokens)
- Modify: `netlify/lib/auth.test.ts`
- Modify: `netlify/tests/session-cookie.ts` e os testes em `netlify/tests/` que chamam `signIn()`, que agora é `async`

**Interfaces:**
- Consumes: `getAuthProvider`, `authConfigured`, `Tokens`, `Session` (Task 1)
- Produces:
  ```ts
  export const SESSION_SECONDS = 604800;
  export function sessionCookies(tokens: Tokens | null): string[]; // null = apagar os dois (Max-Age=0)
  export function readTokens(req: Request): { accessToken: string; refreshToken: string };
  export function resolveSession(req: Request): Promise<{ session: Session; setCookies: string[] } | null>;
  export function denyWithoutSession(req: Request): Promise<Response | null>;
  export function protect(handler: (req: Request, context: Context, session: Session) => Promise<Response>): Handler;
  export { reply, notConfigured };       // mantidos
  // session-cookie.ts:
  export function signIn(email?: string): Promise<{ cookie: string }>;
  // instala (uma vez por teste) memoryAuth({ 'teste@casa.br': 'senha-de-teste', 'outra@casa.br': 'senha-de-teste' })
  // e devolve os dois cookies do e-mail pedido (padrão 'teste@casa.br')
  ```

- [ ] **Step 1: Write the failing tests** em `auth.test.ts`:
  - Os dois cookies trazem `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/` e `Max-Age=604800`, com os nomes `__Host-sessao` e `__Host-renova`. Com `NETLIFY_DEV=true` ficam sem prefixo e sem `Secure`. Com `sessionCookies(null)` → `Max-Age=0`.
  - Access token válido → handler roda com `session.user` e `session.accessToken`, sem `Set-Cookie`, e com `Cache-Control: private, no-store`.
  - Access token inválido e refresh válido → handler roda com o access token **novo**, e a resposta traz os dois `Set-Cookie` novos. Duas chamadas em paralelo com o mesmo refresh → as duas passam (Review Focus 2).
  - Access e refresh inválidos → 401 `{ code: 'session' }`, com `Set-Cookie` apagando os dois (Review Focus 3).
  - Sem cookies → 401 `session`. Sem `SUPABASE_*` → 503.
- [ ] **Step 2: Run** `npx vitest run netlify/lib/auth.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** em `auth.ts`.
  - Remover `checkPassword`, `createSessionToken`, `verifySessionToken`, `sign` e o uso de `sameSecret` (apagar o `secrets.ts` se nenhum módulo usar mais).
  - `protect` acrescenta `setCookies` na resposta com `headers.append('Set-Cookie', …)`.
  - Ajustar `discover`, `search`, `movie` e `meta` à nova assinatura de `protect`. Eles ignoram o `session`.
- [ ] **Step 4: Run** `npx vitest run netlify/lib netlify/tests/discover.test.ts netlify/tests/search.test.ts netlify/tests/movie-meta.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit:** `git commit -am "feat: sessão com tokens do Supabase em cookies HttpOnly e renovação automática"`

### Task 3: Login por e-mail e `/api/session`

**Files:**
- Modify: `netlify/functions/login.mts`, `netlify/functions/session.mts`
- Modify: `netlify/tests/auth.test.ts`

**Interfaces:**
- Consumes: `getAuthProvider().signIn/signOut`, `sessionCookies`, `resolveSession` (Tasks 1–2)
- Produces:
  - `POST /api/login {email, password}` → 200 `{ ok: true }` com os dois cookies.
  - `GET /api/session` → 200 `{ ok: true, email }`.
  - `DELETE /api/session` → 200 e cookies apagados.

- [ ] **Step 1: Write the failing tests** em `netlify/tests/auth.test.ts`:
  - **Login certo:** com `memoryAuth({'levi@casa.br':'senha-certa'})`, responde 200 e dois `Set-Cookie`. O corpo não contém nenhum token.
  - **Normalização:** `{ email: ' Levi@Casa.BR ', password }` → 200.
  - **Recusas 401:** senha errada → 401 `{ error: 'E-mail ou senha incorretos' }`. E-mail inexistente → 401 com o **mesmo** corpo.
  - **Validação 400:** e-mail sem `@`, vazio ou com 255 caracteres → 400. Senha com 201 caracteres → 400.
  - **Método e tipo:** `GET` → 405. `text/plain` → 415.
  - **Supabase fora do ar:** provedor cujo `signIn` lança → 502 `{ error: 'Não deu para entrar agora' }` (Review Focus 4).
  - **Config:** `loginConfig.rateLimit` igual a `{ windowLimit: 5, windowSize: 180, aggregateBy: ['ip','domain'] }`.
  - **`GET /api/session`:** com sessão → `{ ok: true, email }`. Sem sessão → 401 `session`.
  - **`DELETE /api/session`:** chama `signOut(at,'local')` e apaga os dois cookies. Se `signOut` lançar, ainda assim apaga os cookies e responde 200.
  - **Rotas protegidas:** o teste atual que confere que todas as rotas exigem sessão continua passando com `await signIn()`.
- [ ] **Step 2: Run** `npx vitest run netlify/tests/auth.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** nos dois handlers, aplicando as Global Constraints de e-mail e senha.
- [ ] **Step 4: Run** o mesmo comando. Expected: PASS.
- [ ] **Step 5: Commit:** `git commit -am "feat: login por e-mail e senha no Supabase"`

### Task 4: `POST /api/password` — troca de senha segura

**Files:**
- Create: `netlify/functions/password.mts`
- Test: `netlify/tests/password.test.ts`

**Interfaces:**
- Consumes: `protect` (o handler recebe `session`), `getAuthProvider().changePassword/signOut`, `sessionCookies`
- Produces: `POST /api/password {currentPassword, newPassword}`
  - 200 `{ ok: true }` com cookies novos.
  - 400 `{ error }` para senha nova fraca, igual à atual ou fora de 8–72 caracteres.
  - 401 `{ error: 'Senha atual incorreta', code: 'current-password' }`.

- [ ] **Step 1: Write the failing tests:**
  - **Sucesso:** sessão válida e senha atual certa → 200 com dois `Set-Cookie`. Depois disso, `signIn` com a antiga → `null` e com a nova → tokens. Uma segunda sessão do mesmo usuário, aberta antes, fica revogada: chamada com o cookie dela → 401 `session`.
  - **Senha atual errada:** 401 com `code: 'current-password'`. A senha não muda e a outra sessão continua valendo.
  - **Recusas 400:** nova com 7 caracteres, nova com 73 caracteres, nova igual à atual (`same`) e `weak` vindo do provedor. Nos quatro casos a outra sessão continua (Review Focus 5).
  - **Guardas:** sem sessão → 401 `session`. `GET` → 405. `text/plain` → 415.
  - **Rate limit:** `config.rateLimit` igual ao do login. `config.path === '/api/password'`.
- [ ] **Step 2: Run** `npx vitest run netlify/tests/password.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `password.mts` com `protect`, usando `session.user.email`. Em caso de `ok`, chamar `signOut(newTokens.accessToken, 'others')` e responder com `sessionCookies(newTokens)`.
- [ ] **Step 4: Run** o mesmo comando. Expected: PASS.
- [ ] **Step 5: Commit:** `git add netlify/functions/password.mts netlify/tests/password.test.ts && git commit -m "feat: troca de senha que confere a atual e encerra as outras sessões"`

### Task 5: Favoritos de cada usuário numa tabela do Supabase (servidor)

**Files:**
- Create: `supabase/migrations/20261128_favoritos.sql`
- Modify: `netlify/lib/favorites-store.ts` (sai o Blobs, entra o Supabase; a interface passa a ser criada por sessão)
- Modify: `netlify/lib/favorites-store.test.ts`
- Delete: `netlify/lib/favorites-blobs.test.ts`
- Modify: `netlify/functions/favorites.mts` (usa a sessão; remove `guardHouseCode` e `houseCodeConfigured`)
- Delete: `netlify/lib/house-code.ts`, `netlify/lib/house-code.test.ts`
- Modify: `shared/types.ts` (remover `writable` de `FavoritesResponse`)
- Modify: `netlify/tests/favorites.test.ts`

**Interfaces:**
- Consumes: `protect` com `Session` (Task 2), `supabaseFor(accessToken)` (Task 1)
- Produces:
  ```ts
  // FavoritesStore e FavoriteRecord: mesmos métodos e campos de hoje (list, count, get, put, remove)
  export function getFavoritesStore(session: Session): FavoritesStore; // já restrito ao usuário da sessão
  export function memoryStore(): { forUser(userId: string): FavoritesStore }; // um Map com chave `${userId}/${mode}/${id}`
  export function setFavoritesStoreForTests(s: ReturnType<typeof memoryStore> | null): void;
  ```
  - `PUT/DELETE /api/favorites/:mode/:id` exigem só a sessão e agem nos favoritos do usuário logado.
  - `FavoritesResponse = { results: FavoriteCard[] }`.

- [ ] **Step 1: Escrever a migração SQL** em `supabase/migrations/20261128_favoritos.sql`:

  ```sql
  create table public.favoritos (
    user_id       uuid        not null default auth.uid() references auth.users(id) on delete cascade,
    mode          text        not null check (mode in ('familia', 'casal')),
    movie_id      integer     not null check (movie_id > 0),
    title         text        not null,
    year          integer,
    poster_path   text,
    backdrop_path text,
    rating        jsonb,
    added_at      timestamptz not null default now(),
    primary key (user_id, mode, movie_id)
  );

  alter table public.favoritos enable row level security;
  revoke all on public.favoritos from anon;

  create policy "favoritos: dono lê"     on public.favoritos for select to authenticated using ((select auth.uid()) = user_id);
  create policy "favoritos: dono cria"   on public.favoritos for insert to authenticated with check ((select auth.uid()) = user_id);
  create policy "favoritos: dono altera" on public.favoritos for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
  create policy "favoritos: dono apaga"  on public.favoritos for delete to authenticated using ((select auth.uid()) = user_id);
  ```

  **Rodar no painel:** o usuário cola o SQL em **SQL Editor → New query → Run**. Depois confere que a tabela aparece em **Table Editor** com "RLS enabled".
- [ ] **Step 2: Write the failing tests:**
  - **Isolamento** (Review Focus 1), em `favorites.test.ts`, com `await signIn('teste@casa.br')` e `await signIn('outra@casa.br')`:
    - A guarda o filme 10 → o `GET` de B não traz o 10;
    - `DELETE` de B no 10 → 200, e o 10 continua na lista de A;
    - A e B guardam o 10 → cada um vê o seu.
  - **Sem código da casa:** com sessão e **sem** `X-House-Code`, o `PUT` → 200 e o filme vai para a lista do usuário.
  - **Sem sessão:** → 401 `session` e nada é gravado.
  - **Resposta do `GET`:** não traz `writable`.
  - **Limite:** o de 200 é contado por usuário. Com A em 200, B ainda grava.
  - **Falha do store:** `put` que lança → 502 "Falha ao acessar os favoritos" (Review Focus 4).
  - **Store:** em `favorites-store.test.ts`, os testes de hoje passam a rodar sobre `memoryStore().forUser('u1')`, com mais um teste de que `forUser('u2')` não enxerga as linhas de `u1`.
  - **Remoções:** apagar os testes de "código errado" e "sem HOUSE_CODE → 503".
- [ ] **Step 3: Run** `npx vitest run netlify/tests/favorites.test.ts netlify/lib/favorites-store.test.ts`. Expected: FAIL.
- [ ] **Step 4: Implement.**
  - **`supabaseStore(session)`:** usa `supabaseFor(session.accessToken).from('favoritos')`.
  - **Mapeamento:** converte `snake_case` ↔ `FavoriteRecord`.
  - **`put`:** `upsert` com `onConflict: 'user_id,mode,movie_id'` e `user_id: session.user.id`.
  - **`count`:** `select('*', { count: 'exact', head: true })`.
  - **Erros:** qualquer `error` do Supabase → `throw`. O `viaStore` já transforma isso em 502.
  - **Filtro explícito:** mesmo com o RLS, filtrar `eq('user_id', session.user.id)` em todas as consultas, como segunda barreira.
  - **`favorites.mts`:** cria o store com `getFavoritesStore(session)`. Atualizar o comentário do `rateLimit`.
- [ ] **Step 5: Run** `npx vitest run netlify`. Expected: PASS.
- [ ] **Step 6: Commit:** `git add supabase netlify shared && git commit -m "feat: favoritos de cada usuário numa tabela do Supabase com RLS"`

### Task 6: Tela de login com e-mail (navegador)

**Files:**
- Modify: `src/api.ts` (`login(email, password)`, `checkSession` devolve `{ ok: true; email: string }`)
- Modify: `src/components/LoginScreen.tsx`
- Modify: `src/AuthGate.test.tsx`

**Interfaces:**
- Consumes: `POST /api/login {email, password}` (Task 3)
- Produces: `login(email: string, password: string): Promise<unknown>`

- [ ] **Step 1: Write the failing tests** em `AuthGate.test.tsx`, ajustando os atuais:
  - **Campos:** sem sessão, há dois campos: "E-mail" (`type="email"`, `autoComplete="username"`) e "Senha" (`type="password"`, `autoComplete="current-password"`).
  - **Envio:** o corpo enviado é `JSON.stringify({ email, password })`.
  - **Botão:** "Entrar" fica desabilitado enquanto um dos dois estiver vazio.
  - **Recusa:** 401 → "E-mail ou senha incorretos." O campo de senha é limpo e o e-mail continua preenchido.
  - **Erros:** 502 → "Não deu para entrar agora. Tente de novo em instantes." 503 → "O login ainda não foi configurado no servidor."
  - **Armazenamento:** nem a senha nem o e-mail ficam no `localStorage` ou no `sessionStorage`.
  - **Sair:** troca o teste "esquece o código da casa" por "Sair volta ao login".
- [ ] **Step 2: Run** `npx vitest run src/AuthGate.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.** O foco inicial vai para o campo de e-mail. Depois de uma recusa, o foco vai para o campo de senha.
- [ ] **Step 4: Run** o mesmo comando. Expected: PASS.
- [ ] **Step 5: Commit:** `git commit -am "feat: tela de login com e-mail e senha"`

### Task 7: Favoritos sem código da casa (navegador)

**Files:**
- Modify: `src/useFavorites.ts` (remover `needsCode`, `wrongCode`, `submitCode`, `cancelCode`, `writable` e o ramo 401/503 do código)
- Modify: `src/api.ts` (`addFavorite(f, id)` e `removeFavorite(f, id)` sem cabeçalho)
- Modify: `src/App.tsx`, `src/components/SettingsPanel.tsx` e quem mais ler `fav.writable` (`grep -rn "writable\|HouseCode" src`)
- Delete: `src/houseCode.ts`, `src/components/HouseCodeDialog.tsx`
- Modify: `src/useFavorites.test.ts`

**Interfaces:**
- Consumes: favoritos servidos só com sessão (Task 5)
- Produces: `FavoritesState` sem os campos do código da casa. `toggle(card)` grava direto.

- [ ] **Step 1: Write the failing tests** em `useFavorites.test.ts`:
  - `toggle` sem nada no `localStorage` chama `PUT` na hora, sem diálogo.
  - Erro 401 `session` desfaz o filme e não mostra aviso, porque o AuthGate cuida disso.
  - Os avisos 409 e 422 continuam como hoje.
  - Apagar os testes de código da casa.
- [ ] **Step 2: Run** `npx vitest run src/useFavorites.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** as remoções. Tirar também a seção "Código da casa" do `SettingsPanel`.
- [ ] **Step 4: Run** `npm test && npx tsc --noEmit`. Expected: PASS, sem referência restante a `houseCode` ou `HOUSE_CODE` (`grep -rni "house.\?code" src netlify shared` vazio).
- [ ] **Step 5: Commit:** `git commit -am "feat: favoritos gravam direto com a sessão; sai o código da casa"`

### Task 8: Tela "Trocar senha" (navegador)

**Files:**
- Create: `src/components/ChangePasswordDialog.tsx`
- Modify: `src/api.ts` (`changePassword(current, next)`)
- Modify: `src/components/ProfileGate.tsx` (botão "Trocar senha" ao lado de "Sair", só dentro do AuthGate)
- Test: `src/ChangePasswordDialog.test.tsx`

**Interfaces:**
- Consumes: `POST /api/password` (Task 4)
- Produces:
  - `changePassword(currentPassword: string, newPassword: string): Promise<unknown>`
  - `<ChangePasswordDialog onClose={() => void} />`

- [ ] **Step 1: Write the failing tests:**
  - **Campos:** o diálogo (`role="dialog"`, `aria-label="Trocar senha"`) tem "Senha atual" (`autoComplete="current-password"`), "Nova senha" e "Confirme a nova senha" (os dois com `autoComplete="new-password"`).
  - **Validação no navegador**, sem chamar a API:
    - nova com menos de 8 caracteres → "A nova senha precisa ter pelo menos 8 caracteres.";
    - confirmação diferente → "As senhas novas não são iguais.";
    - nova igual à atual → "A nova senha precisa ser diferente da atual.".
  - **Sucesso:** 200 → "Senha trocada. Os outros aparelhos vão precisar entrar de novo." e os campos são limpos.
  - **Erros do servidor:** 401 `current-password` → "Senha atual incorreta." (o usuário continua logado). 400 → mostra o `error` do servidor. 429 → "Muitas tentativas. Aguarde alguns minutos."
  - **Comportamento de diálogo:** Esc fecha e o foco volta ao botão "Trocar senha", como no `HouseCodeDialog` de hoje.
- [ ] **Step 2: Run** `npx vitest run src/ChangePasswordDialog.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.** Reaproveitar a armadilha de foco e o fechamento por Esc do `HouseCodeDialog` (removido na Task 7; recuperar pelo git) e as classes `sheet` e `field`.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit:** `git commit -am "feat: trocar senha pela tela de perfis"`

### Task 9: Copiar os favoritos atuais para a conta do Levi e tirar o Blobs

Os favoritos de hoje são de todos. Eles são copiados uma única vez para `levidelmiro@gmail.com`. O script roda na máquina do usuário e **não** usa `service_role`: entra como o próprio Levi, e o RLS aceita a gravação.

**Files:**
- Create: `scripts/migrar-favoritos.ts`

**Interfaces:**
- Consumes: `supabaseFor` e `signIn` do Supabase (Task 1), a tabela `favoritos` (Task 5)

- [ ] **Step 1: Escrever o script.**
  - **Leitura:** lê todos os blobs do store `favoritos` (`getStore({ name: 'favoritos', siteID, token })`, com `NETLIFY_SITE_ID` e `NETLIFY_AUTH_TOKEN` passados na linha de comando, nunca gravados em arquivo).
  - **Login:** pede e-mail e senha no terminal, com a senha sem eco, e faz `signInWithPassword`.
  - **Gravação:** faz `upsert` de cada favorito com `mode` vindo da chave `mode/id`.
  - **Relatório:** imprime "N lidos, N gravados". O script pode rodar de novo sem duplicar (`upsert`).
- [ ] **Step 2: Rodar com o usuário:** `npx tsx scripts/migrar-favoritos.ts`. Expected: o número de gravados é igual ao de lidos, e o **Table Editor** mostra as linhas com o `user_id` do Levi.
- [ ] **Step 3: Conferir no app** (`npm run dev`): entrar como Levi e ver os mesmos favoritos de antes nos dois perfis.
- [ ] **Step 4: Remover o Blobs.** Com o usuário de acordo, `npm uninstall @netlify/blobs` e apagar `scripts/migrar-favoritos.ts`. O store `favoritos` do Netlify pode ser apagado depois pelo painel, quando o usuário quiser.
- [ ] **Step 5: Commit:** `git commit -am "chore: favoritos antigos migrados para o Supabase; sai o Netlify Blobs"`

### Task 10: Documentação e teste de ponta a ponta com o Supabase real

**Files:**
- Modify: `README.md` (seções de senhas, variáveis, favoritos e estrutura), `.env.example`

- [ ] **Step 1: README.**
  - Trocar a tabela de senhas por `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY`.
  - Explicar como criar usuários (painel, cadastro público desligado) e como redefinir uma senha esquecida (painel → Users → usuário → Send password recovery, ou definir uma nova).
  - Registrar que trocar a senha encerra os outros aparelhos.
  - Registrar que cada usuário tem os próprios favoritos na tabela `favoritos`, protegida por RLS, e que deploy previews e produção usam o mesmo banco.
- [ ] **Step 2: Rodar `npm run build`.** Expected: sem erros.
- [ ] **Step 3: Testar com `npm run dev`** e o usuário real:
  - entrar com o e-mail;
  - guardar e apagar um favorito;
  - trocar a senha;
  - num segundo navegador já logado, confirmar que a próxima ação volta ao login;
  - entrar com a nova senha.
- [ ] **Step 4: Testar o isolamento com o RLS real** (Review Focus 1):
  - o usuário cria no painel um segundo usuário de teste;
  - entra com ele e confirma que a lista de favoritos vem vazia;
  - guarda um filme e confirma, entrando como Levi, que o filme não aparece na lista do Levi;
  - apaga o usuário de teste. Os favoritos dele somem juntos (`cascade`).
- [ ] **Step 5: Commit:** `git commit -am "docs: login com Supabase, troca de senha e favoritos por usuário"`

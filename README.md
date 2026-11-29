# 🍿 Catálogo de Filmes

App da casa para achar rápido um filme bom para ver em família ou em casal. Ele mostra o que está disponível no Brasil para assinatura, aluguel ou compra (o YouTube só aparece quando a JustWatch o registra no Brasil; hoje não registra), com o filtro "Só os nossos" para Netflix e Prime Video.

Dados: [TMDB](https://www.themoviedb.org) · Disponibilidade: [JustWatch](https://www.justwatch.com/br).

## 1. Token do TMDB

1. Crie uma conta em https://www.themoviedb.org e abra **Settings → API**.
2. Copie o **API Read Access Token**, o token longo que começa com `eyJ`.
3. Copie `.env.example` para `.env` e cole o token:

   ```
   TMDB_TOKEN=eyJ...
   ```

O token fica só no servidor (Netlify Functions) e nunca vai para o navegador.

## Login e usuários (Supabase)

O login é por e-mail e senha, via Supabase Auth. Configure no `.env` (e nas variáveis do Netlify):

| Variável | Para que serve |
| --- | --- |
| `SUPABASE_URL` | URL do projeto no Supabase |
| `SUPABASE_PUBLISHABLE_KEY` | Chave publicável (publishable) do projeto. Não é segredo, mas fica só no servidor. Nunca use a chave `service_role`/secret |

### Preparar o projeto no Supabase (uma vez)

1. Em **SQL Editor**, rode o conteúdo de [`supabase/migrations/20261128_favoritos.sql`](supabase/migrations/20261128_favoritos.sql) (cria a tabela `favoritos` com RLS).
2. Em **Authentication → Sign In / Providers** (e **Policies** de senha): desligue **Allow new users to sign up** (cadastro público desligado), deixe a senha mínima em **8** caracteres exigindo **letras e dígitos**, e ligue **Secure password change**.
3. Crie cada pessoa em **Authentication → Users → Add user**, com e-mail e senha, marcando **Auto Confirm User**.

- **Criar usuários:** o cadastro público está desligado. No painel do Supabase, abra **Authentication → Users → Add user**, informe e-mail e senha (8 a 72 caracteres) e marque **Auto Confirm User**.
- **Esqueci a senha:** ainda não há fluxo por e-mail no app. No painel, abra **Users →** o usuário **→ Send password recovery**, ou defina uma senha nova.
- **Trocar a senha:** botão **Trocar senha** na tela "Quem vai assistir hoje?". Pede a senha atual e encerra a sessão dos outros aparelhos: eles voltam ao login na próxima ação (a sessão é conferida no Supabase a cada chamada).
- A sessão dura 7 dias e é renovada automaticamente, em cookies `HttpOnly`, `Secure` e `SameSite=Strict` (`__Host-sessao` e `__Host-renova`). O botão **Sair** fica na tela "Quem vai assistir hoje?".
- **Limite de tentativas** (por IP): login e troca de senha, 5 tentativas a cada 3 minutos; favoritos, 60 por minuto.
- Se o Supabase estiver fora do ar ou demorar mais de 5 segundos, a API responde 502 com uma mensagem própria.
- Toda a API (`/api/*`) exige sessão. A interface (HTML, CSS e JavaScript) é pública, mas não tem senhas nem dados.

## 2. Rodar no computador

Precisa do **Node 22** ou mais novo (o Netlify usa o 22, fixado no `netlify.toml`).

```bash
npm install
npm run dev        # abre em http://localhost:8888 (front + funções)
npm test           # testes
```

Para testar no celular, use a mesma rede Wi-Fi e acesse `http://<ip-do-computador>:8888`.

## 3. Publicar no Netlify (grátis)

1. Crie uma conta em https://app.netlify.com.
2. Rode `npx netlify-cli login` e depois `npx netlify-cli init` (ou importe o repositório pelo site).
3. Em **Site configuration → Environment variables**, crie `TMDB_TOKEN`, `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY`, marcando **Contains secret values**.
4. Rode `npx netlify-cli deploy --prod`. O push na `main` **não** publica: siga o [checklist de deploy](docs/checklist-deploy.md).

No celular, abra a URL publicada e use **Compartilhar → Adicionar à Tela de Início** (iPhone) ou **⋮ → Instalar app** (Android).

## Serviços da casa

O padrão fica em [`shared/config.ts`](shared/config.ts) (`HOUSE_PROVIDER_IDS`): Netflix `8`, Netflix Standard with Ads `1796`, Amazon Prime Video `119` e Amazon Prime Video with Ads `2100`. No app, dá para trocar em ⚙️ → Configurações. Para conferir os IDs:

```bash
curl -s -H "Authorization: Bearer $TMDB_TOKEN" \
  "https://api.themoviedb.org/3/watch/providers/movie?watch_region=BR" | grep -oE '"provider_id":[0-9]+,"provider_name":"[^"]+"'
```

## Favoritos

Cada usuário tem os próprios favoritos, separados por perfil (Família e Casal), na tabela `public.favoritos` do Supabase (migração em [`supabase/migrations/20261128_favoritos.sql`](supabase/migrations/20261128_favoritos.sql)). A tabela é protegida por RLS: o servidor acessa com o token do próprio usuário, então ninguém lê ou altera favoritos de outro. Ao apagar um usuário, os favoritos dele somem junto. Os deploy previews e a produção usam o mesmo banco: o que for guardado ou apagado num preview vale também no site de verdade.

## Estrutura

- `shared/`: regras puras (filtros, classificação indicativa BR→EUA, configuração)
- `netlify/functions/`: `/api/login`, `/api/session` (GET confere, DELETE sai), `/api/password` (troca a senha), `/api/discover`, `/api/movie/:id`, `/api/meta`, `/api/search`, `/api/favorites` (GET lista; PUT/DELETE em `/api/favorites/:mode/:id`)
- `netlify/lib/`: `auth-provider` (fala com o Supabase Auth), `auth` (sessão por cookies e renovação), cliente do TMDB (com cache) e conversão dos filmes; `favorites-store` (favoritos no Supabase, com o token do usuário) e `concurrency` (limita o paralelismo das chamadas ao TMDB)
- `src/`: interface em React

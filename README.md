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

## Senhas

São duas, conferidas só no servidor e nunca gravadas no código:

| Variável | Para que serve |
| --- | --- |
| `SITE_PASSWORD` | Senha de acesso, pedida na tela de login |
| `HOUSE_CODE` | Código da casa, pedido para guardar ou apagar favoritos (pelo menos 6 caracteres, diferente da senha de acesso) |
| `SESSION_SECRET` | Chave que assina a sessão (32 caracteres ou mais). Gere com `openssl rand -hex 32` |

Coloque as três no `.env`. Sem `SITE_PASSWORD` e `SESSION_SECRET`, o app fica fechado.

- A sessão dura 7 dias, num cookie `HttpOnly`, `Secure` e `SameSite=Strict`. O botão **Sair** fica na tela "Quem vai assistir hoje?".
- Toda a API (`/api/*`) exige sessão. A interface (HTML, CSS e JavaScript) é pública, mas não tem senhas nem dados.
- O login aceita 5 tentativas a cada 3 minutos por IP; os favoritos, 60 chamadas por minuto.
- Trocar `SITE_PASSWORD` ou `SESSION_SECRET` (e publicar de novo) encerra todas as sessões. **Sair** só apaga o cookie daquele aparelho.

## 2. Rodar no computador

```bash
npm install
npm run dev        # abre em http://localhost:8888 (front + funções)
npm test           # testes
```

Para testar no celular, use a mesma rede Wi-Fi e acesse `http://<ip-do-computador>:8888`.

## 3. Publicar no Netlify (grátis)

1. Crie uma conta em https://app.netlify.com.
2. Rode `npx netlify-cli login` e depois `npx netlify-cli init` (ou importe o repositório pelo site).
3. Em **Site configuration → Environment variables**, crie `TMDB_TOKEN`, `SITE_PASSWORD`, `SESSION_SECRET` e `HOUSE_CODE`, marcando **Contains secret values**.
4. Rode `npx netlify-cli deploy --prod`.

No celular, abra a URL publicada e use **Compartilhar → Adicionar à Tela de Início** (iPhone) ou **⋮ → Instalar app** (Android).

## Serviços da casa

O padrão fica em [`shared/config.ts`](shared/config.ts) (`HOUSE_PROVIDER_IDS`): Netflix `8`, Netflix Standard with Ads `1796`, Amazon Prime Video `119` e Amazon Prime Video with Ads `2100`. No app, dá para trocar em ⚙️ → Configurações. Para conferir os IDs:

```bash
curl -s -H "Authorization: Bearer $TMDB_TOKEN" \
  "https://api.themoviedb.org/3/watch/providers/movie?watch_region=BR" | grep -oE '"provider_id":[0-9]+,"provider_name":"[^"]+"'
```

## Favoritos da casa

Os favoritos são compartilhados entre os aparelhos e guardados no Netlify Blobs, separados por perfil (Família e Casal). Para poder gravar, crie `HOUSE_CODE` no `.env` e nas variáveis do Netlify, com pelo menos 6 caracteres e nada óbvio. Sem ele, os favoritos ficam só para leitura. O código é enviado no cabeçalho `X-House-Code` (nunca na URL). Os deploy previews usam o mesmo store de favoritos da produção: o que for guardado ou apagado num preview vale também no site de verdade.

## Estrutura

- `shared/`: regras puras (filtros, classificação indicativa BR→EUA, configuração)
- `netlify/functions/`: `/api/login`, `/api/session` (GET confere, DELETE sai), `/api/discover`, `/api/movie/:id`, `/api/meta`, `/api/search`, `/api/favorites` (GET lista; PUT/DELETE em `/api/favorites/:mode/:id`)
- `netlify/lib/`: `auth` (sessão e senha de acesso), cliente do TMDB (com cache) e conversão dos filmes; `favorites-store` (Netlify Blobs, um blob por favorito), `house-code` (confere o `HOUSE_CODE`) e `concurrency` (limita o paralelismo das chamadas ao TMDB)
- `src/`: interface em React

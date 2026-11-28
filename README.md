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
3. Em **Site configuration → Environment variables**, crie `TMDB_TOKEN` com o seu token.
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
- `netlify/functions/`: `/api/discover`, `/api/movie/:id`, `/api/meta`, `/api/search`, `/api/favorites` (GET lista; PUT/DELETE em `/api/favorites/:mode/:id`)
- `netlify/lib/`: cliente do TMDB (com cache) e conversão dos filmes; `favorites-store` (Netlify Blobs, um blob por favorito), `house-code` (confere o `HOUSE_CODE`) e `concurrency` (limita o paralelismo das chamadas ao TMDB)
- `src/`: interface em React

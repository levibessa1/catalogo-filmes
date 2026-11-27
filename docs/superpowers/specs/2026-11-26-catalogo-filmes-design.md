# Catálogo de Filmes para Casa — Design

Data: 2026-11-26

## Intenção e porquê

Achar **rápido** um filme bom para assistir em família ou em casal, entre os filmes que já estão incluídos nas assinaturas de streaming da casa. O problema a resolver é a "meia hora escolhendo o que ver". O app é de uso **exclusivo da casa do autor** (ele e a esposa, às vezes a família), usado principalmente pelo celular, na hora de decidir.

## Objetivos

- Listar **todos** os filmes disponíveis em qualquer serviço de streaming na região **Brasil (BR)**, por **assinatura, aluguel ou compra** (incluindo **YouTube** para aluguel/compra).
- Filtro por **tipo de acesso**: Assinatura / Aluguel / Compra (multi-seleção).
- Filtro **"Só os nossos"** (liga/desliga) que restringe ao que está **incluído na assinatura** dos serviços da casa (Netflix e Prime Video) — ou seja, sem pagar a mais. Ligado, ele força tipo de acesso = Assinatura. *(decisão do Claude: ligado por padrão, já que o uso principal é decidir rápido o que dá para ver agora; o estado fica salvo no aparelho.)*
- Filtro opcional por serviço específico (escolher um ou mais da lista de serviços BR).
- Priorizar filmes "bons": nota alta no TMDB com número mínimo de votos.
- Dois modos de uso:
  - **Família**: filtra por classificação indicativa brasileira (limite configurável, padrão até 12 anos).
  - **Casal**: sem filtro de idade; permite escolher gêneros.
- Lista curta e escaneável: pôster, título, nota, duração, ano e em qual serviço assistir.
- Botão **"Sorteia um pra gente"** que escolhe um filme aleatório dentre os resultados filtrados.
- Funcionar bem no celular e poder ser "instalado" na tela inicial (PWA).

## Não-objetivos

- Contas de usuário, login, múltiplas casas.
- Séries (apenas filmes nesta versão).
- Preços de aluguel/compra (o TMDB não fornece preços; o app mostra só onde alugar/comprar e leva ao link).
- Opções gratuitas com anúncios (`free`/`ads`) — fora por ora *(decisão do Claude; fácil de adicionar depois como mais um tipo de acesso)*.
- Catálogo completo armazenado localmente / banco de dados próprio.
- App nativo em loja.

## Anti-objetivos (seria fracasso mesmo funcionando)

- Escolher demorar mais do que antes (listas enormes, muitos cliques, filtros complicados).
- Com "Só os nossos" ligado, aparecer filme que não está nas assinaturas da casa ("ah, esse é só pra alugar").
- Com o filtro desligado, não deixar claro em qual serviço o filme está.
- Expor a chave do TMDB publicamente.
- Aparecer filme impróprio no modo Família.

## Restrições

- Dados de streaming do TMDB vêm da **JustWatch**, por região. É obrigatório creditar TMDB e JustWatch na interface (ex.: rodapé com logos/texto).
- `/discover/movie` retorna no máximo 500 páginas (20 itens cada); irrelevante na prática, pois mostraremos poucas páginas ordenadas por qualidade.
- Chave/token do TMDB deve ficar **apenas no servidor** (variável de ambiente da função serverless).
- Custo zero: plano gratuito de hospedagem.

## Abordagens consideradas

1. **Página só no navegador** (chamada direta ao TMDB) — mais simples, mas expõe a chave se publicada. Descartada.
2. **Web app + função serverless intermediária (escolhida)** — React no front, função no Netlify/Vercel que repassa chamadas ao TMDB com a chave escondida. Publicável com segurança, gratuita, usável no celular como PWA.
3. **App nativo (React Native/Expo)** — muito mais trabalho e publicação burocrática, sem ganho real para uma lista de filmes. Descartada.

O autor escolheu a **abordagem 2**.

## Design

### Arquitetura

- **Front-end**: React + Vite (TypeScript), PWA (manifest + service worker básico para "instalar"; não precisa funcionar offline).
- **Back-end**: uma função serverless (`/api/discover` e `/api/movie/:id` ou equivalente) que:
  - recebe parâmetros já limitados (modo, gêneros, página);
  - chama a API v3 do TMDB com o token de leitura (Bearer) em variável de ambiente;
  - aplica parâmetros fixos (`watch_region=BR`, `language=pt-BR`) e valida os variáveis (serviços, tipos de acesso, gêneros, modo, limites);
  - retorna JSON enxuto ao front.
- **Hospedagem**: Netlify (front + Netlify Functions). Vercel é alternativa equivalente — escolha do builder.

### Consulta principal (TMDB `/discover/movie`)

Parâmetros base:
- `watch_region=BR`
- `with_watch_providers=<ids separados por |>` (OU lógico) — **só enviado** quando "Só os nossos" está ligado (ids da casa) ou quando o usuário escolheu serviços específicos; sem filtro, a consulta traz filmes de qualquer serviço no BR, nos tipos de acesso selecionados
- `with_watch_monetization_types=<tipos selecionados separados por |>` — valores `flatrate`, `rent`, `buy`; padrão com "Só os nossos" desligado: `flatrate|rent|buy`; com ele ligado: `flatrate`
- `language=pt-BR`
- `sort_by=vote_average.desc`
- `vote_count.gte=<mínimo, padrão 500>`
- `vote_average.gte=<mínimo, padrão 6.5>`

Gêneros: filtro **opcional nos dois modos** (`with_genres`, lista de `/genre/movie/list`). Nenhum gênero é forçado no modo Família. *(decisão do Claude: filtro em vez de "priorizar", para não precisar mesclar várias consultas.)*

Modo **Casal**: sem filtro de idade.

Modo **Família** — classificação com **fallback para EUA** (decisão do autor):
- A consulta discover **não** usa `certification.lte` (isso descartaria filmes sem classificação BR).
- Para cada candidato, a função busca `/movie/{id}?append_to_response=release_dates,watch/providers` e determina a classificação:
  1. usa a classificação **BR** se existir;
  2. senão, usa a **US** convertida para a escala BR;
  3. se não houver nenhuma das duas, o filme é **escondido**.
- Mapeamento US → BR *(decisão do Claude, conservadora)*: G → L, PG → 10, PG-13 → 14, R → 16, NC-17 → 18.
- Mantém o filme se a classificação resultante ≤ limite (padrão 12). Escala BR: L, 10, 12, 14, 16, 18.
- A função percorre páginas do discover até juntar uma página de resultados válidos (ex.: 20) ou atingir um teto de páginas por requisição (ex.: 5). Respostas de detalhes devem ser cacheadas, pois o custo de chamadas cresce.
- A interface mostra a classificação usada e, quando vier dos EUA, indica isso (ex.: "12 (EUA: PG-13→14)" ou um selo "classif. EUA").

Para mostrar **em qual serviço** está cada filme: usar `/movie/{id}/watch/providers` (resultado `BR.flatrate`), ou `append_to_response=watch/providers` ao buscar detalhes. A duração vem de `/movie/{id}` (`runtime`). O builder pode buscar detalhes apenas dos itens exibidos.

### Configuração da casa

Na lista, cada filme mostra o(s) logo(s) dos serviços onde está, agrupados por tipo de acesso a partir de `watch/providers` → `BR.flatrate`, `BR.rent`, `BR.buy` (ex.: "Assinatura: Netflix · Aluguel: YouTube, Apple TV · Compra: YouTube"). O YouTube aparece como um provider comum nas listas `rent`/`buy` (o builder confere o ID em `/watch/providers/movie?watch_region=BR`; referência: YouTube 192). A disponibilidade do YouTube depende do que a JustWatch registra para o BR.

Em `/discover/movie`, o filtro de tipo de acesso é por filme, não por par serviço+tipo: um filme que é "assinatura em outro serviço" e "aluguel na Netflix" passaria no filtro combinado. Por isso, quando "Só os nossos" está ligado, a função deve **confirmar** em `watch/providers` que o filme está em `BR.flatrate` de algum serviço da casa, e descartar os que não estiverem.

Ainda na lista, com o filtro desligado, filmes dos serviços da casa ganham um destaque (ex.: selo "temos"). *(decisão do Claude)*

**Serviços da casa (padrão do filtro "Só os nossos"):** Netflix e Amazon Prime Video, região BR. Como o plano da Netflix não foi informado, incluir as duas entradas do TMDB (Netflix e Netflix Standard with Ads). O builder confere os IDs em `/watch/providers/movie?watch_region=BR` (referência: Netflix 8, Netflix Standard with Ads 1796, Amazon Prime Video 119).

**Quem vale:** a configuração do aparelho é enviada à função, que **aceita e valida** os valores (IDs de serviços em lista conhecida, limite na escala BR, nota 0–10, votos ≥ 0). Na ausência de configuração no aparelho, vale o padrão do servidor. *(decisão do Claude: uso doméstico, sem necessidade de travar no servidor.)*

Tela de **Configurações** no app, salva no `localStorage` do aparelho:
- serviços assinados (lista vinda de `/watch/providers/movie?watch_region=BR`, com logos);
- limite de idade do modo Família;
- nota mínima e votos mínimos (com padrões acima).

Como cada celular guarda sua própria configuração, também deve existir um **padrão definido no servidor** (variável de ambiente ou arquivo de config) usado quando o aparelho não tem configuração salva.

### Telas

```
[ Família ]  [ Casal ]                    ⚙️
[✓ Só os nossos: Netflix · Prime Video]   [Serviços ▾]
[Assinatura] [Aluguel] [Compra]
─────────────────────────────────────────
 Pôster  Título (ano)   ★ 7.6  1h36  Assinatura: [Netflix]  🏠 temos
 Pôster  Título (ano)   ★ 7.5  1h43  Aluguel/Compra: [YouTube] [Apple TV]
 ...  (carregar mais)
        [ 🎲 Sorteia um pra gente ]
─────────────────────────────────────────
Dados: TMDB · Disponibilidade: JustWatch
```

- Tocar num filme abre detalhes: sinopse, gêneros, classificação, trailer (link YouTube via `/movie/{id}/videos`, se houver) e link para a página do filme no TMDB/JustWatch.
- Sorteio: escolhe aleatoriamente entre os resultados das primeiras páginas carregadas e mostra em destaque, com "sortear de novo".

### Erros

- Falha na API: mensagem simples e botão "tentar de novo".
- Nenhum resultado: sugerir afrouxar filtros (nota/gêneros).

## Deixado para o builder

- Vercel x Netlify; biblioteca de UI/CSS; estrutura de pastas.
- Cache das respostas na função serverless (recomendado, ex.: alguns minutos/horas).
- Quantas páginas buscar para o sorteio.
- Detalhes visuais (tema escuro recomendado para uso à noite).
- Testes: unitários para montagem de parâmetros da consulta, para a confirmação "Só os nossos" (flatrate em serviço da casa), para a regra de classificação (BR → US → esconder, e o mapeamento) e para o sorteio.

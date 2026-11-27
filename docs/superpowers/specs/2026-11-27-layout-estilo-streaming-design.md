# Layout no estilo Netflix — Design curto

Data: 2026-11-27 · Complementa `2026-11-26-catalogo-filmes-design.md` (regras de dados inalteradas).

## Intenção
A escolha do filme deve parecer navegar num streaming conhecido: um destaque grande no topo e fileiras horizontais de pôsteres por gênero, para escolher pelo "clima" da noite.

## Objetivos
- **Tela "Quem vai assistir?"** sempre que o app abre, com dois perfis grandes: **Família** e **Casal**. No cabeçalho, um seletor permite trocar de perfil. Substitui o botão de modo atual.
- **Destaque (hero)** no topo:
  - imagem de fundo larga (`backdrop_path` do TMDB) com degradê escuro;
  - título grande, ★ nota · duração · classificação e sinopse curta (até 3 linhas);
  - botões **▶ Trailer**, **ⓘ Mais informações** e **🎲 Sorteia**.
  - O filme em destaque é sorteado entre os 10 primeiros de "Os mais bem avaliados" a cada abertura. O **🎲** sorteia entre todos os filmes já carregados e troca o destaque.
- **Fileiras horizontais** de pôsteres (proporção 2:3), deslizáveis com o dedo e com setas no computador:
  - primeira fileira: **"Os mais bem avaliados"** (sem filtro de gênero);
  - **Família:** Animação (16), Família (10751), Aventura (12), Comédia (35), Fantasia (14);
  - **Casal:** Comédia (35), Romance (10749), Drama (18), Suspense (53), Ação (28), Crime (80), Ficção científica (878);
  - fileira sem nenhum filme fica escondida;
  - no fim de cada fileira, um cartão "Ver mais" carrega a próxima página (`nextPage`).
- **Pôster:** imagem, selo de classificação no canto e "🏠" quando `isHouse` e "Só os nossos" está desligado. Ao tocar, abre os detalhes.
- **Detalhes** num modal grande: imagem de fundo, título, nota/duração/classificação, gêneros, sinopse, onde assistir (por tipo), Trailer, TMDB e "Onde assistir".
- **Filtros:**
  - abaixo do cabeçalho, um chip "Só os nossos" e um botão "Filtros", que abre o painel com tipo de acesso e serviços;
  - as configurações (⚙️) continuam como estão;
  - os chips de gênero saem, porque as fileiras fazem esse papel.
- **Visual:** fundo `#141414`, vermelho de destaque `#E50914`, texto branco/cinza, tipografia sem serifa em negrito nos títulos, cabeçalho transparente que escurece ao rolar.
- **Rodapé** de créditos TMDB/JustWatch mantido.

## Não-objetivos / anti-objetivos
- **Nada da marca Netflix:** sem logo, sem nome e sem a fonte proprietária. O app mantém nome e ícone próprios.
- **Nada de vídeo tocando sozinho** no destaque.
- **A regra de dados não muda:** Família, "Só os nossos" e classificação BR→EUA continuam como estão.
- **Anti-objetivo:** a tela inicial ficar lenta ou estourar o limite de chamadas do TMDB.

## Abordagens
1. **Uma busca `/api/discover` por fileira, carregada quando a fileira se aproxima da tela** *(escolhida pelo Claude)*: reaproveita o endpoint, as fileiras aparecem aos poucos e a carga no TMDB fica espalhada.
2. Endpoint único `/api/home` com todas as fileiras: a primeira resposta demora mais e corre risco de timeout no Netlify. Descartada.

O usuário escolheu fileiras por gênero (em vez de "por onde assistir").

## Mudanças técnicas
- `MovieCard` ganha `backdropPath: string | null`, vindo de `backdrop_path` em `toMovieCard`.
- **Cliente:**
  - cada fileira chama `fetchDiscover({ ...filters, genreIds: [id] }, page)`;
  - "Os mais bem avaliados" e as 2 primeiras fileiras de gênero carregam já de início, e as demais via `IntersectionObserver` (~300px antes de aparecer);
  - trocar filtros ou perfil recarrega as fileiras.
- **Perfil:** fica salvo em `filters.mode`. A tela de perfis aparece em toda abertura do app; como é tela inicial, não precisa ser lembrada.
- **Imagens:** backdrop `w1280` (hero) e `w780` (modal); pôster `w342`.

## Deixado para o builder
- Animação de entrada, tamanho exato dos pôsteres por largura de tela e ícones dos perfis (emoji ou SVG simples).
- Testes:
  - fileira vazia fica escondida;
  - trocar de perfil muda os gêneros das fileiras;
  - "Ver mais" usa `nextPage`;
  - o 🎲 troca o destaque;
  - `toMovieCard` preenche `backdropPath`.

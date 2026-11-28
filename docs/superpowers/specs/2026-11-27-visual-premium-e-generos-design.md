# Visual premium "veludo e latão" + seletor de gêneros

Data: 2026-11-27

## Intenção

O app da casa deve parecer uma sala de cinema em casa, premium e aconchegante. Os filmes muito bem avaliados merecem um acabamento especial. Também falta um jeito direto de escolher um gênero tradicional ("hoje quero comédia").

## Objetivos

- Trocar a identidade visual inteira pela direção C, escolhida no modelo: veludo bordô com detalhes em latão (dourado).
- Pôsteres com **nota ≥ 8,0** ganham moldura de dourado polido.
- Seletor com os gêneros principais. Ao escolher um gênero, as fileiras dão lugar a uma grade só daquele gênero, e "Tudo" volta às fileiras (opção A).

## Fora do escopo

- Mudanças no servidor (Netlify Functions): o parâmetro `genres` já existe e funciona.
- Tema claro, alternância de temas, novos filtros, novas telas.

## O que não pode acontecer (anti-objetivos)

- Dourado em tudo. Se ficar com cara de cassino, a moldura dos filmes 8+ perde o sentido. O latão fica em filetes finos, estados ativos e na moldura especial.
- Perder legibilidade: texto marfim sobre bordô com contraste AA.
- Quebrar favoritos, troca de perfil, "Só os nossos" ou carregamento das fileiras. Os testes atuais continuam passando, ajustados só onde o texto ou ícone mudou de propósito.

## Abordagens consideradas

1. **Reestilizar o app atual e criar dois componentes novos (escolhida).** O CSS é reescrito em `src/styles.css`, e entram `GenreBar` e `GenreGrid`. Reaproveita a lógica e os testes.
2. Reescrever com uma biblioteca de componentes visuais (ex.: Tailwind). Descartada: muito trabalho e risco para o mesmo resultado.
3. Tema separado e alternável. Descartada: ninguém pediu dois visuais, e dobraria a manutenção.

## Decisões de visual

**Cores (tokens em `:root`):**

| Token | Valor | Uso |
|---|---|---|
| `--veludo` | `#1c080c` | fundo |
| `--veludo-alto` | `#3a1119` | brilho do degradê radial do topo |
| `--superficie` | `#2a0d13` | painéis, barra inferior, cartões vazios |
| `--superficie-2` | `#3b151d` | chips, botões secundários |
| `--marfim` | `#f1e4d3` | texto |
| `--marfim-suave` | `#c9a99a` | texto secundário |
| `--latao` | `#c8a15a` | filetes, foco, ícones |
| `--latao-claro` | `#e7cf9c` | texto em latão, notas |
| `--latao-polido` | degradê `#f6e2ae → #a8772e → #f6e2ae` | moldura 8+, chip ativo |

O fundo usa um degradê radial suave do bordô mais claro no topo para o mais escuro, como luz de palco.

**Tipografia:** Marcellus nos títulos (cumprimento, título do destaque, títulos de fileira e de painel) e Figtree no texto e nos botões. Saem Fraunces e Manrope.

**Moldura dos filmes 8+:** vale em todo pôster com `voteAverage >= 8.0` (fileiras, grade de gênero, favoritos e resultados de busca). A borda tem 2px no degradê latão polido, com brilho suave em volta e o selo da nota em pílula escura com borda de latão. Os demais pôsteres não têm borda e mostram a nota normal. O limite fica numa constante única (`PREMIUM_MIN_SCORE = 8`) em `shared/config.ts`.

**Destaque (hero):** formato de arco de palco, com topo elíptico e cantos inferiores levemente arredondados, e duplo filete de latão por dentro. O raio é limitado para o arco não ficar exagerado no computador. A nota aparece em latão claro.

**Notas** passam a usar vírgula ("8,4"), como no português.

**Ícones:** saem os emojis de interface (⚙️, 🎲, ⓘ, ▶, ▾, 🏠) e entram ícones de traço fino em SVG, na cor latão. Os nomes acessíveis dos botões continuam os mesmos. Os emojis dos perfis (👨‍👩‍👧, 💑) ficam, dentro de um aro de latão.

**Movimento:** quase nenhum. Só a resposta a ações (abrir painel, passar o mouse no pôster), sempre respeitando "reduzir movimento".

## Decisões do seletor de gêneros

**Lista (fixa, em `shared/genres.ts`), na ordem:** Tudo, Ação, Aventura, Animação, Comédia, Drama, Fantasia, Ficção científica, Romance, Suspense, Terror e Documentário. IDs do TMDB: 28, 12, 16, 35, 18, 14, 878, 10749, 53, 27, 99.

- No perfil **Família**, Terror não aparece e entra "Família" (10751) depois de Animação.

**Posição:** logo abaixo do destaque, em uma linha que rola para o lado. Ao rolar a página, a barra gruda logo abaixo do cabeçalho, para trocar de gênero sem voltar ao topo. Só aparece na aba Descobrir.

**Estilo:** pílulas de texto discretas, e a ativa no latão polido com texto escuro (`aria-pressed`).

**Ao escolher um gênero:**

- O destaque continua.
- As fileiras dão lugar a uma grade com título (ex.: "Comédia"). São 3 colunas no celular, 5 no tablet e 7 no computador.
- A grade usa `fetchDiscover` com os filtros atuais e `genreIds: [id]`, de modo que "Só os nossos", nota mínima e idade continuam valendo.
- "Ver mais" no fim carrega a próxima página.
- Estados: "Carregando…" com pôsteres de esqueleto, e mensagem vazia com direção ("Nenhuma comédia com esses filtros. Desligue 'Só os nossos' para ver aluguel e compra.") e o mesmo tipo de mensagem para erro com "Tentar de novo".
- "Tudo" volta às fileiras.

**Memória da escolha:** o gênero escolhido não é salvo entre visitas, e volta para "Tudo" ao trocar de perfil ou de filtros. Fica num estado do `App`, fora de `Filters`, para não mexer em `localStorage` nem nos favoritos.

## Telas afetadas

- Quem vai assistir hoje, cabeçalho, destaque, fileiras, pôster, favoritos (grade e busca).
- Painéis de detalhes, filtros, configurações e código da casa, barra inferior, aviso (toast) e rodapé.
- Todas passam a usar os novos tokens.

## Fica a critério de quem constrói

- Espaçamentos finos, tamanhos exatos de fonte (escala coerente) e desenho exato dos ícones SVG.
- Se o ajuste de "grudar" a barra de gêneros atrapalhar no iPhone (área segura), pode desistir de grudar e manter a barra parada abaixo do destaque.
- Conferir os pontos acima em tela de celular (375px) e de computador.

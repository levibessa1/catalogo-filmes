# Favoritos da casa e visual "Sala de estar": design

Data: 2026-11-27 · Complementa `2026-11-26-catalogo-filmes-design.md` e `2026-11-27-layout-estilo-streaming-design.md`. A parte **Visual** deste documento substitui a seção "Visual" do design de layout. A estrutura de destaque, fileiras por gênero e tela de perfis continua.

## Intenção e porquê

- **Favoritos da Família:** guardar os filmes que a família quer **rever**.
- **Favoritos do Casal:** guardar os filmes que **mais marcaram** o casal, para os momentos em que eles querem rever um desses.
- Os favoritos ficam **perto do catálogo, mas separados dele**. Não aparecem misturados nas fileiras.
- **Visual novo:** clean, moderno, premium e aconchegante, com identidade própria e sem a aparência de Netflix. O autor escolheu a direção **"Sala de estar"**: escuro quente, como luz de abajur.

## Objetivos

1. **Duas listas da casa**, uma por perfil (`familia`, `casal`). São **as mesmas em todos os aparelhos** (decisão do autor).
2. **Tela própria de favoritos**, acessada por uma **barra de navegação inferior** com dois itens: **Descobrir** (o catálogo atual) e **♥ Favoritos** (decisão do autor). A tela mostra só a lista do perfil escolhido.
3. **Como adicionar um filme:**
   - pelos **detalhes** de qualquer filme, com o botão "♡ Guardar nos favoritos da Família/do Casal";
   - por uma **busca por nome** na tela de favoritos, para filmes que não aparecem no catálogo. Isso acontece, por exemplo, com filmes abaixo da nota mínima, com menos votos ou fora dos streamings.
4. **Para remover:** nos detalhes, o mesmo botão passa a "♥ Nos favoritos", e tocar nele remove o filme.
5. **O favorito não some:** continua na lista mesmo que saia da Netflix ou do Prime Video. Cada item mostra onde assistir **hoje**. Quando o filme não estiver em streaming nenhum, mostra "Fora dos streamings".
6. **Proteção:** qualquer pessoa com o app pode ver as listas. Para **adicionar ou remover**, o aparelho precisa do **código da casa**, digitado uma vez e lembrado (proposta do Claude, aceita na conversa).
7. **No perfil Família**, o limite de idade vale também para a busca e para a lista de favoritos.
8. **Visual "Sala de estar"** aplicado ao app inteiro (ver **Visual**).

## Não-objetivos

- Contas por pessoa, login ou listas individuais. A lista é do perfil, não de quem marcou.
- Ordenar a lista à mão, escrever notas ou dar estrelas próprias aos favoritos.
- Marcar no catálogo quais filmes já são favoritos. A separação é intencional. *(decisão do Claude)*
- Séries, uso offline e tema claro.
- Trocar o nome ou os ícones do app (PNG do PWA). Fica para depois.

## Anti-objetivos (fracasso mesmo funcionando)

- Alguém de fora da casa conseguir alterar as listas.
- Um favorito desaparecer sozinho: porque saiu do streaming, porque o TMDB falhou ou porque dois aparelhos marcaram ao mesmo tempo.
- Aparecer filme impróprio nos favoritos ou na busca do perfil Família.
- O visual novo ofuscar na sala escura, com fundos brancos e áreas grandes muito claras, ou continuar parecendo Netflix.
- Os favoritos se misturarem com as fileiras do catálogo.

## Restrições

- Hospedagem Netlify com custo zero. O token do TMDB e o código da casa ficam **só no servidor**, em variáveis de ambiente.
- Créditos TMDB e JustWatch continuam no rodapé.
- Dados de streaming vêm de `watch/providers` → `BR`, como já é hoje.

## Abordagens consideradas (onde guardar as listas)

1. **Netlify Blobs (escolhida pelo autor):** armazenamento que já vem com o Netlify, sem conta nem banco para configurar. Gravar **um registro por favorito** evita que duas gravações simultâneas se sobrescrevam. A limitação é não permitir consultas elaboradas, que uma lista de favoritos não precisa.
2. **Netlify DB (Postgres):** também é integrado ao Netlify, mas exige provisionar o banco e criar tabelas. É trabalho demais para duas listas.
3. **Serviço externo (Supabase ou Firebase):** acrescenta mais uma conta, mais chaves para proteger e mais um serviço que pode sair do ar. Descartada.

Sobre o lugar dos favoritos, o autor comparou três opções: tela própria, estante no topo do catálogo e escolha na entrada. Escolheu a **tela própria**. Sobre o visual, comparou Bilheteria, Locadora, Álbum, Sala de estar, Linho e Veludo, e escolheu a **Sala de estar**.

## Design

### Armazenamento (servidor)

- Store do Netlify Blobs: `favoritos`. Dependência: `@netlify/blobs`.
- Cada favorito é uma chave `<perfil>/<tmdbId>` (ex.: `casal/550`), com o valor JSON:
  `{ id, title, year, posterPath, backdropPath, rating, addedAt }`, com `addedAt` em ISO 8601 e `rating` no formato `MovieRating | null` vigente na hora de adicionar.
  Essa cópia mínima garante que o item continue aparecendo mesmo quando o TMDB falhar. A classificação guardada permite que, na Família, um item `stale` seja filtrado sem sumir nem aparecer indevidamente *(decisão do Claude)*.
- O cliente do Blobs usa `consistency: 'strong'`, para que um filme adicionado apareça na lista logo em seguida.
- Adicionar um filme que já está na lista não muda nada: mantém o `addedAt` original. Remover um filme ausente responde sucesso.
- Limite de **200 favoritos por perfil** *(decisão do Claude)*. Ao passar dele, a resposta é um erro claro.

### Código da casa

- Variável de ambiente `HOUSE_CODE` no Netlify e no `.env`, documentada em `.env.example` e no README.
- As gravações exigem o cabeçalho `X-House-Code`. A comparação é em tempo constante (`crypto.timingSafeEqual` sobre os hashes). Código errado → `401`. `HOUSE_CODE` ausente no servidor → `503` com "Favoritos desativados: configure HOUSE_CODE", e a leitura continua funcionando.
- A leitura **não** pede código.
- No aparelho, o código fica no `localStorage`, numa chave própria e separada das configurações. Não entra na URL nem nos parâmetros de filtro.
- Não haverá limite de tentativas. *(decisão do Claude: uso doméstico. O README recomenda um código de pelo menos 6 caracteres que não seja óbvio.)*

### Endpoints novos

| Rota | O que faz |
|---|---|
| `GET /api/favorites?mode=&house=&ageLimit=` | Lista os favoritos do perfil, do mais recente para o mais antigo. Para cada um, busca `/movie/{id}` com `release_dates,watch/providers` (pelo `tmdbGet` com cache existente; no máximo 8 em paralelo) e devolve os cartões com onde assistir e classificação atuais. Se o TMDB falhar num item, ou se a função passar de um **orçamento de ~6 s** *(decisão do Claude, para não estourar o limite de 10 s do Netlify)*, os itens que faltarem voltam da cópia guardada, com `providers` vazio, a `rating` guardada e `stale: true`. A lista nunca falha inteira por causa do TMDB. Não há paginação: a lista volta inteira. **Família:** esconde o que passar de `ageLimit` e o que não tiver classificação, como no catálogo, usando a classificação atual ou, nos itens `stale`, a guardada. Esses filmes **não são apagados** da lista. A resposta também traz `writable: boolean`, que indica se `HOUSE_CODE` está configurado *(decisão do Claude)*. |
| `PUT /api/favorites/:mode/:id` | Adiciona. O servidor busca o filme no TMDB para montar a cópia mínima e validar o `id`. **Família:** recusa com `422` um filme acima do `ageLimit` enviado ou sem classificação. |
| `DELETE /api/favorites/:mode/:id` | Remove. |
| `GET /api/search?q=&mode=&house=&ageLimit=` | Pesquisa no TMDB `/search/movie` (`language=pt-BR`, `include_adult=false`, 1ª página) e enriquece cada resultado como no discover. **Não** aplica nota mínima, votos nem "Só os nossos". **Família:** filtra por classificação. `q` precisa ter de 2 a 100 caracteres. |

`mode`, `house` e `ageLimit` são validados com o `parseFilters` existente. `:id` só aceita dígitos.

### Tipos

- `FavoriteCard = MovieCard & { addedAt: string; stale?: boolean }`.
- `GET /api/favorites` devolve `{ results: FavoriteCard[]; writable: boolean }`.
- O `ageLimit` chega ao `PUT` como parâmetro de query, igual ao `GET`.
- O cliente guarda o conjunto de IDs favoritos do perfil atual, para o botão dos detalhes saber se o filme já está na lista.

### Telas

**Barra inferior** (fixa, só depois de escolher o perfil). Respeita a área segura do iPhone (`env(safe-area-inset-bottom)`).

```
┌──────────────────────────────┐
│        ◉ Descobrir    ♡ Favoritos        │
└──────────────────────────────┘
```

Ela troca entre as duas telas sem recarregar o catálogo: as fileiras já carregadas continuam montadas. O "Só os nossos" e o botão "Filtros" aparecem **só** em Descobrir.

**Tela Favoritos**

```
Os que nos marcaram            (Casal)  |  Para rever  (Família)
4 filmes · Casal        (conta só os visíveis, sem revelar os escondidos pela idade)
[ 🔍 Adicionar um filme pelo nome…      ]
┌────────┐ ┌────────┐
│ pôster │ │ pôster │      grade: 2 colunas no celular,
└────────┘ └────────┘      4 a 6 no computador
Título             Título
Netflix            Fora dos streamings
```

- Abaixo de cada pôster: título e uma linha de onde assistir. Mostra "Na Netflix" ou "No Prime Video" quando o filme estiver em algum serviço da casa (`isHouse`), o primeiro serviço de assinatura quando houver, "Aluguel ou compra" quando só der para alugar ou comprar, e "Fora dos streamings" quando não estiver em nenhum.
- Tocar abre o **mesmo modal de detalhes** do catálogo.
- **Busca:** ao digitar, os resultados substituem a grade, com espera de 400 ms após a última tecla. Cada resultado mostra pôster, título, ano e um botão ♡/♥ que adiciona ou remove ali mesmo. Limpar o campo volta à lista.
- **Lista vazia:** "Nenhum filme guardado ainda. Busque pelo nome ou toque em ♡ nos detalhes de um filme."
- Quando o `GET` traz `writable: false`, a tela funciona só para leitura e mostra um aviso discreto. Os corações da busca e dos detalhes ficam desativados.

**Modal de detalhes:** ganha o botão de favorito ao lado do Trailer. Mostra "♡ Guardar nos favoritos do Casal" / "da Família" ou "♥ Nos favoritos".

**Atualização otimista:** o coração muda na hora e volta ao estado anterior, com uma mensagem curta, se a gravação falhar.

**Código da casa:** na primeira gravação sem código salvo, abre um pequeno painel "Código da casa" com campo e botão "Salvar". Com código errado (`401`), o app apaga o código salvo e pede de novo. Em ⚙️ Configurações há uma linha para trocar ou esquecer o código.

### Visual "Sala de estar"

Tokens (substituem os atuais em `:root`). O tema é só escuro.

| Token | Valor | Uso |
|---|---|---|
| `--bg` | `#1b1714` | fundo marrom-carvão |
| `--surface` | `#221d19` | barra inferior, painéis |
| `--surface-2` | `#2a241f` | cartões, chips, campos |
| `--text` | `#efe6da` | texto creme |
| `--muted` | `#a89a8a` | texto secundário |
| `--accent` | `#d9895b` | terracota: botões principais, item ativo, coração |
| `--on-accent` | `#1b1714` | texto sobre terracota |
| `--border` | `rgba(239,230,218,.10)` | divisórias |

- **Tipografia** (Google Fonts): **Fraunces** (400/600) em títulos, nomes de fileira e título do destaque, e **Manrope** (400/500/700) no texto e na interface. Os números de nota usam algarismos tabulares.
- **Formas:** pôsteres com cantos de 14px, pills e botões totalmente arredondados, painéis e modal com 20px. Sombras suaves e quentes. Não há bordas brancas duras.
- **Espaço:** mais respiro entre fileiras (≈32px) e margens laterais generosas.
- **Destaque:** vira um **cartão com cantos arredondados**, inset nas margens, em vez de ocupar a tela toda. Tem imagem de fundo com degradê para `--bg`, a etiqueta "Sugestão para hoje", título em Fraunces, nota · duração · classificação, sinopse de até 3 linhas e os botões ▶ Trailer (terracota), ⓘ Mais informações e 🎲 Outra sugestão (tons de superfície).
- **Cabeçalho:** uma saudação em Fraunces conforme o horário do aparelho ("Bom dia", "Boa tarde" a partir das 12h, "Boa noite" a partir das 18h) *(decisão do Claude)* e o seletor de perfil discreto. Ao rolar, ganha fundo `--bg` levemente translúcido com desfoque.
- **Tela de perfis:** fundo `--bg`, pergunta "Quem vai assistir hoje?" em Fraunces e avatares circulares. Família em verde-sálvia `#8d9b78`, Casal em terracota. Os emojis atuais continuam.
- **Etiquetas no pôster:** o selo de idade e a nota usam fundo `--bg` translúcido e cantos arredondados. Na nota, a estrela é terracota, não verde.
- **Movimento:** transições curtas (150 a 200ms). No hover, o pôster cresce no máximo 1.03. Respeita `prefers-reduced-motion`.
- Sem vermelho `#e50914`, sem preto puro e sem branco puro em áreas grandes.
- `theme-color` e o manifesto do PWA passam a `#1b1714`.

## Deixado para o builder

- Componentes e arquivos novos: tela de favoritos, barra inferior, painel do código, cliente da API.
- Como carregar as fontes (link no `index.html` com `display=swap`) e o fallback de sistema.
- Ícones da barra inferior (SVG simples ou caracteres).
- Animação de entrada da grade de favoritos.
- Detalhes responsivos no computador, onde a barra inferior pode virar abas no cabeçalho, desde que continue com dois itens.
- Testes, no mínimo:
  - `PUT` sem código ou com código errado → 401; sem `HOUSE_CODE` → 503;
  - `PUT` repetido não duplica nem muda `addedAt`;
  - `DELETE` de filme ausente responde sucesso;
  - a lista vem ordenada por `addedAt` decrescente;
  - na Família, a lista esconde filmes acima do limite sem apagá-los, e o `PUT` acima do limite → 422;
  - falha do TMDB num item → ele volta com `stale: true`, a partir da cópia guardada; na Família, o item `stale` é filtrado pela classificação guardada;
  - estourado o orçamento de tempo, os itens restantes voltam `stale`, sem erro;
  - `writable` reflete a presença de `HOUSE_CODE`;
  - a busca valida `q` e filtra por idade na Família;
  - no cliente: o coração faz atualização otimista e volta ao estado anterior em caso de erro; trocar de perfil troca a lista; a barra inferior alterna as telas sem recarregar as fileiras.
- Os testes de servidor usam um store em memória no lugar do Netlify Blobs.

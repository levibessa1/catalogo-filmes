# Setas no destaque (destaques do ano) e letreiro legível

Data: 2026-11-28. Continua `2026-11-28-casal-sala-de-cinema-design.md`, na mesma branch e no mesmo pull request.

## Intenção

Dar um jeito de **passar pelos filmes em destaque** como num carrossel, com filmes recentes e bem avaliados que dá para ver hoje em casa. E deixar a frase do letreiro **fácil de ler**.

## O que muda

### 1. Lista do destaque: "mais bem avaliados do ano" (opção A)

- O destaque passa a vir de uma lista própria: filmes com **lançamento nos últimos 12 meses** (até hoje), da melhor nota para a menor, respeitando os filtros atuais ("Só os nossos", nota mínima, idade da Família e serviços).
- Filmes recentes têm menos votos, então essa lista usa um mínimo de votos menor: **o menor entre o mínimo configurado e 100**.
- **Servidor:** o `/api/discover` aceita `recent=1`. Com ele, a busca no TMDB ganha `primary_release_date.gte` = hoje − 365 dias e `primary_release_date.lte` = hoje (datas `AAAA-MM-DD`), e o mínimo de votos acima. Sem `recent`, nada muda.
- **Plano B:** se a lista do ano vier vazia ou falhar, o destaque usa a lista que existe hoje ("Os mais bem avaliados"). O destaque nunca fica vazio por causa disso.
- **Filme inicial:** sorteado entre os 10 primeiros da lista do destaque, como hoje.
- **"Outra sugestão":** continua existindo e sorteia dentro da mesma lista do destaque.

### 2. Setas para passar os filmes (nos dois perfis)

- Duas setas, uma de cada lado do destaque, **brancas, translúcidas e discretas**: um ícone fino sobre um círculo escuro bem transparente, que fica mais visível ao passar o mouse ou focar com o teclado.
- "›" (`aria-label="Próximo destaque"`) vai para o próximo filme da lista e "‹" (`aria-label="Destaque anterior"`) volta ao anterior. No fim da lista, volta ao começo, e vice-versa.
- **Casal:** as setas ficam sobre as laterais do telão. Cada troca passa pelo projetor aquecendo, como já acontece quando a imagem muda.
- **Família:** as setas ficam dentro do palco, sem cobrir as cortinas nem o título.
- Com 1 filme ou nenhum na lista, as setas não aparecem.
- Toque mínimo de 44px. Sem animação própria.

### 3. Letreiro legível (Casal)

- Sai a Stint Ultra Condensed, que é fina demais. Entra uma condensada mais encorpada, a **Oswald peso 500**.
- A frase fica maior (cerca de 1,15rem no celular e 1,35rem no computador), e o autor fica um pouco maior e em peso 500.
- A frase continua com no máximo 2 linhas em 320px. O quadro e as cores não mudam.

## Abordagem

Só uma forma faz sentido: um parâmetro novo no endpoint que já existe (`recent=1`) e uma lista do destaque no `App`, com índice e navegação.

Descartei duas alternativas:
- **Endpoint novo:** duplicaria a lógica de filtros.
- **Filtrar datas no navegador:** traria filmes antigos e desperdiçaria páginas.

## Fora do escopo

- Filmes em cartaz nos cinemas (opção C).
- Mudar as fileiras.
- Mudar o visual da sala ou do palco além das setas.

## O que não pode acontecer

- As setas chamarem mais atenção que o filme.
- O destaque ficar vazio quando a lista do ano estiver vazia.
- A frase do letreiro passar de 2 linhas no celular.

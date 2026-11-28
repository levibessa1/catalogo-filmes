# Ajustes do perfil Família e da moldura dourada

Data: 2026-11-28. Continua o trabalho de `2026-11-27-visual-premium-e-generos-design.md`, na mesma branch e no mesmo pull request.

## Intenção

O perfil Família deve ser seguro e com cara de sessão para crianças, sem fugir do visual veludo e latão. A moldura dourada deve marcar só os filmes que têm nota 8 de fato.

## O que muda

**1. Moldura só a partir de 8 cravado.**
- `isPremium(v)` passa a ser `v >= 8` com a nota crua do TMDB, sem arredondar.
- Para nota e moldura nunca se contradizerem, `formatScore` passa a **cortar** a segunda casa em vez de arredondar: 7,95 aparece como "7,9" e fica sem moldura.
- O corte usa uma pequena tolerância contra erro de ponto flutuante: 8,0 continua "8,0".

**2. Gêneros do Família (só nos menus, opção A).**
- A barra fica com: Tudo, Ação, Aventura, Animação, Família, Fantasia, Ficção científica.
- A fileira fixa "Comédia" sai do Família, que fica com: Os mais bem avaliados, Animação, Família, Aventura, Fantasia.
- Filmes com vários gêneros continuam aparecendo (ex.: uma animação que também é comédia).
- O Casal não muda.

**3. Classificação fixa em até 10 anos no Família.**
- Uma constante `FAMILY_AGE_LIMIT = '10'` passa a valer sempre, inclusive nos aparelhos que já tinham "12" guardado.
- O seletor "Idade máxima no modo Família" sai das Configurações.
- Efeito colateral: favoritos da Família com classificação acima de 10 podem deixar de aparecer na lista. Eles continuam guardados.

**4. Visual do Família: palco de fantoches + gêneros com desenhos (A + B do modelo).**
- Só no perfil Família, ativado por um atributo no topo do app (ex.: `data-perfil="familia"`). O Casal fica exatamente como está.
- **Destaque como palquinho:** franja de festa no alto em bordô com filete de latão polido, e cortinas listradas bordô nas laterais. O arco de palco atual dá lugar a cantos retos e arredondados. O texto continua centralizado.
- **Estrelinhas douradas** bem discretas e paradas no fundo da página, sem animação.
- **Ícone em cada gênero** da barra, em latão e de traço fino, no mesmo estilo dos ícones atuais: Ação (raio), Aventura (montanha), Animação (carinha sorrindo), Família (casa), Fantasia (castelo), Ficção científica (foguete). "Tudo" fica sem ícone. Os nomes acessíveis continuam só o texto.
- **Cantos mais redondos** nos pôsteres e nas pílulas de gênero.

## Abordagem

Só uma forma faz sentido: estilos do Família escopados pelo atributo no topo do app, mais um mapa de ícones por gênero.

Descartei um tema separado inteiro, porque duplicaria todo o CSS para mudar quatro detalhes.

## Fora do escopo

- Servidor: o filtro de idade já existe e só passa a receber sempre "10" no Família.
- Tela "Quem vai assistir hoje", Casal, cores, fontes.

## O que não pode acontecer

- O Família virar outro app, com cores ou fontes diferentes.
- Animação decorativa.
- Perder legibilidade do título no palco, porque as cortinas não podem cobrir o texto no celular de 375px.

## Fica a critério de quem constrói

O desenho exato da franja, das cortinas e dos ícones, a densidade das estrelas e os raios exatos.

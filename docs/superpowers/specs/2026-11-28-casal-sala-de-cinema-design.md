# Casal: "a sala de cinema", letreiro e faixa superior

Data: 2026-11-28. Continua `2026-11-28-ajustes-perfil-familia-design.md`, na mesma branch e no mesmo pull request.

## Intenção

No perfil Casal, escolher o filme deve parecer ir ao cinema: entrar na sala, ver a tela acender, ler o letreiro da fachada. Tudo fica no visual veludo e latão já aprovado. A referência é a sala da foto 1 enviada pelo usuário e um letreiro clássico de fachada. O modelo aprovado é `casal-cinema-v2.html` (no diretório do companheiro visual), com o telão plano.

## O que muda

### 1. Faixa superior, nos dois perfis

- Sai o "Boa noite". A página continua tendo um título, que fica invisível na tela e é lido por leitores de tela ("Catálogo de Filmes").
- Todos os elementos ficam numa linha, alinhados verticalmente ao centro: à esquerda "Só os nossos" e "Filtros", à direita o seletor de perfil e a engrenagem.
- **Família:** só a linha de botões, tanto no celular quanto no computador.

### 2. Letreiro clássico, só no Casal

- **Posição:**
  - no computador (≥ 900px), ocupa o centro da linha, entre os botões;
  - no celular, vai numa segunda linha logo abaixo dos botões, ocupando a largura toda (opção A).
- **Aparência:**
  - um quadro claro e iluminado, em marfim levemente quente (não branco puro, para não roubar a atenção do telão);
  - letras de encaixe em bordô, maiúsculas e com fonte de letreiro, porque aqui as maiúsculas fazem parte do objeto real;
  - moldura escura com filete de latão;
  - o autor numa linha menor embaixo.
- **Frases:** uma frase sorteada a cada visita, da lista fixa abaixo. A frase fica parada, sem rolagem, e quebra em até 2 linhas.
  1. "O cinema é a verdade 24 vezes por segundo." (Jean-Luc Godard)
  2. "O drama é a vida com as partes chatas cortadas." (Alfred Hitchcock)
  3. "Um filme é, ou deveria ser, mais como música do que como ficção." (Stanley Kubrick)
  4. "Os filmes são uma máquina de gerar empatia." (Roger Ebert)
  5. "Cinema é uma questão do que está dentro do quadro e do que fica fora." (Martin Scorsese)
  6. "Nenhuma arte chega tão direto às emoções quanto o cinema." (Ingmar Bergman, adaptada de *Lanterna Mágica*)

  As frases são traduções livres de citações conhecidas. A da Bergman é uma adaptação curta, e por isso traz a marcação "adaptada".

### 3. A sala, só no Casal (o destaque)

- **Telão moderno:** formato 2,39:1, plano, cantos quase retos e moldura preta fina. A imagem do filme (backdrop) preenche a tela, e o título fica sobre a parte de baixo da imagem.
- **Iluminação:**
  - um facho de luz bem fraco do projetor, vindo de trás da plateia;
  - um reflexo quente embaixo da tela.
- **Abaixo da tela:** a nota, o ano, a duração e a classificação, seguidos dos botões "Mais informações" e "Outra sugestão".
- **Poltronas:** uma única fileira baixa no pé da sala, quase da cor do fundo, com filete de latão bem fraco.
- **Projetor aquecendo (carregamento):**
  - **Quando aparece:** enquanto o filme do destaque não chegou, ou a imagem dele não terminou de carregar. Vale ao abrir o app e ao tocar em "Outra sugestão".
  - **Durante o carregamento:** a tela fica apagada e uma luz amarela quente pulsa devagar (cerca de 1,6s por ciclo), com o texto "Preparando a sessão…".
  - **Quando o filme chega:** a imagem acende a partir dessa luz em cerca de 1,2s, e o título e os dados aparecem em seguida.
- **Detalhes do filme (Casal):** o telão do topo dos detalhes usa o mesmo aquecimento até a imagem e os dados chegarem. O fundo atrás do painel escurece, como as luzes da sala baixando.
- **Movimento reduzido:** com "reduzir movimento" ligado, a luz fica acesa sem pulsar e a imagem aparece sem transição.

### 4. Película e parede, só no Casal

- **Película:** só a fileira "Os mais bem avaliados" vira película, com furinhos em cima e embaixo em latão fraco sobre faixa escura e pôsteres com cantos quase retos. As outras fileiras não mudam.
- **Parede:** uma faixa fina (≈ 8px) de listras bordô e latão em cada lateral da página, como a parede da sala.

## Abordagem

Só uma forma faz sentido: continuar com estilos escopados por `data-perfil` (como no Família). Duas peças entram:

- o componente do letreiro, com a lista de frases em um arquivo próprio;
- o estado de "carregando" do destaque.

Descartei um tema separado, pelo mesmo motivo do Família.

## Restrições e cuidados

- O Família não ganha letreiro, sala, película nem parede. Ganha só a faixa superior sem o cumprimento.
- **Altura do cabeçalho:** a barra de gêneros gruda no topo usando hoje uma altura fixa do cabeçalho (106px). Com o letreiro, essa altura passa a variar por perfil e por tela. Ela deve ser medida de verdade, com um observador de tamanho que atualiza a variável CSS, para a barra não ficar escondida embaixo do cabeçalho nem deixar buraco.
- O limiar de rolagem ao trocar de gênero também deve usar essa medida.
- Sem mudanças no servidor.
- Testes atuais que procuram o cumprimento ("Bom dia/Boa tarde/Boa noite") serão atualizados.

## O que não pode acontecer

- O letreiro virar a coisa mais chamativa da tela.
- A frase ficar ilegível no celular.
- O aquecimento atrasar a exibição de um filme que já está carregado.
- Animação fora destes dois momentos: carregar e acender.

## Fica a critério de quem constrói

- A fonte exata do letreiro (algo de encaixe, condensado e com serifa mínima, carregado do Google Fonts).
- Espaçamentos, a intensidade do facho e o desenho do quadro.
- Como esperar o carregamento da imagem.

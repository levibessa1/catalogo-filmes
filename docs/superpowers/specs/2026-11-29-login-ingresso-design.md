# Login: a entrada do cinema, um ingresso premium

Data: 2026-11-29. Branch `feat/login-ingresso`, a partir da `main` (`e67e67d`).

## Intenção

A tela de login tem dois problemas. Parece quebrada: o campo de e-mail fica cinza e diferente do de senha, e o botão desabilitado fica apagado. E é a única tela do app sem o clima de cinema. A ideia é que ela vire **a entrada do cinema**. O formulário passa a ser um **ingresso de papel premium e único**, iluminado pela lanterna do lanterninha.

O modelo aprovado é `ingresso-brilho.html`, no diretório do companheiro visual (`.superpowers/brainstorm/5972-1795982866/content/`, fora do git). Os valores de cor, tamanho e espaçamento saem de lá.

## O que muda

### 1. O ingresso

Fica centralizado na tela, com 300px de largura, ou menos se o espaço não der. A ordem, de cima para baixo:

- **"ATIVE SEU INGRESSO"**, em letra de letreiro (Oswald, maiúsculas) no **vermelho do número de série** (`#9b1b2e`).
- **"Catálogo de Filmes"** em duas linhas, na fonte Marcellus, em **dourado estampado** com leve relevo. Continua sendo o `h1` da página.
- **Linha de dados**, com três colunas:
  - **Data:** dia da semana abreviado + dd/mm, por exemplo "Dom 29/11";
  - **Poltrona:** C;
  - **Hora:** a hora de agora, hh:mm.

  Data e hora vêm do aparelho.
- **Picote:** uma fileira de furinhos, com meias-luas recortadas nas duas laterais.
- **E-mail e Senha:** os rótulos ficam em bordô (`#6a1322`), Oswald, maiúsculas, 11px. Os campos são **linhas impressas para preencher**, sem caixa. O texto digitado sai em letra de máquina de escrever (Courier Prime). O botão de mostrar/esconder senha continua.
- **Botão carimbo:** retangular, bordô, com filete interno claro e o texto **"Entrar na sala"**.
- **Rodapé:** à esquerda, "Valor: 1 pipoca" e "Fila: nenhuma". À direita, o **número de série** "Nº 000000" em vermelho, com 6 dígitos sorteados a cada visita.
- **Microtexto** no pé: "Catálogo de Filmes · Admite um ·", repetido.

### 2. O papel

- Grão fino de papel, com as bordas um pouco mais amareladas.
- Filete duplo dourado por dentro da borda e cantos art déco em latão.
- Guilhoché (linhas finas de cédula) bem fraco atrás do título.
- **Contorno dourado** em volta do ingresso inteiro, que acompanha também as meias-luas do picote, e uma sombra suave embaixo.

### 3. O brilho do título (carta especial)

- **Computador (com mouse):** uma faixa de reflexo corre pelo título e os tons do dourado se deslocam, acompanhando a posição horizontal do mouse na tela. A luz da lanterna "reflete" no dourado.
- **Celular (sem mouse):** um reflexo passa devagar pelo título a cada ~7s.
- **Reduzir movimento:** o título fica dourado e parado.
- O brilho vale **só no título**.

### 4. A lanterna do lanterninha

- Uma luz amarelada, **intensidade média**: raio de ~220px e opacidade de ~0,16 no centro. Fica **atrás** do ingresso, nunca por cima do papel.
- **Computador:** segue o mouse. Quando o mouse sai da janela, enfraquece para ~55%, sem apagar.
- **Celular:** fica **parada**, suave, atrás do ingresso.
- **Reduzir movimento:** continua seguindo o mouse, porque é a pessoa que move. Não entra nenhuma animação automática.

### 5. O que acontece ao usar o ingresso

- **Conferindo o login:** o botão mostra "Rasgando o canhoto…" e fica desabilitado.
- **Deu certo:** a parte de baixo do ingresso (a do formulário) se solta no picote e cai, girando um pouco, em menos de 1s. Só então aparece a escolha de perfil. Com reduzir movimento, a troca é imediata.
- **Deu errado:** nada se rasga. A mensagem aparece dentro do ingresso, acima do botão:

| Situação | Mensagem |
|---|---|
| `401` do nosso servidor (senha errada ou e-mail inexistente) | "Ingresso não reconhecido. Confira e tente de novo." |
| `429` (muitas tentativas) | "Bilheteria fechada por alguns minutos." |
| `502` | "Não deu para entrar agora. Tente de novo em instantes." (igual a hoje) |
| `503` | "O login ainda não foi configurado no servidor." (igual a hoje) |
| sem conexão | "Sem conexão. Tente de novo." (igual a hoje) |
| qualquer outra, **inclusive `401` que não veio do nosso servidor** | "Não deu para entrar. Tente de novo." |

- Os avisos que já existem ("Sua sessão expirou…", "Não deu para conferir a sessão…") aparecem dentro do ingresso, acima dos campos.

### 6. O "senha errada" falso

Hoje, qualquer `401` vira "senha incorreta", inclusive o bloqueio de visitante do Netlify. É a regra das preferências globais.

- **No servidor:** em `netlify/functions/login.mts`, a resposta de credenciais inválidas passa a levar `code: 'credentials'`.
- **No front:** "Ingresso não reconhecido" só aparece com `status === 401` **e** `code === 'credentials'`.

## Abordagens

1. **Reescrever o `LoginScreen` com o CSS do próprio app (escolhida).** O ingresso é feito em HTML e CSS dentro de `src/styles.css`. Um código pequeno passa a posição do mouse para variáveis CSS, que movem a lanterna e o brilho. O rasgo é uma animação CSS. É o padrão do app inteiro, inclusive do letreiro e da sala do Casal.
2. **Arquivo de estilo separado para o login.** Descartada: o app não usa esse padrão, e os tokens do tema ficariam espalhados.
3. **Biblioteca de animação ou canvas.** Descartada: seria uma dependência nova para dois efeitos curtos que o CSS resolve.

Também ficaram de fora, a pedido do usuário: o ingresso em 3D inclinável, o efeito de vidro e o nome "Cine Domus".

## Restrições e cuidados

- **Fonte nova:** a Courier Prime entra no link do Google Fonts que já está no `index.html`.
- **Celular:**
  - o ingresso cabe em telas de 320px com o espaço lateral de 16px;
  - os campos e o botão têm pelo menos 44px de altura;
  - o texto dos campos tem **16px**, senão o iPhone dá zoom ao focar.
- **Preenchimento automático:** o fundo amarelo/cinza que o navegador aplica precisa ser neutralizado (`:-webkit-autofill`), para o campo continuar parecendo papel.
- **Acessibilidade:**
  - foco visível nos campos e no botão;
  - rótulos ligados aos campos;
  - a mensagem de erro continua com `role="alert"` e o aviso com `role="status"`;
  - os enfeites (cantos, guilhoché, microtexto, número de série) ficam fora da leitura de tela (`aria-hidden`).
- **Desempenho:** a posição do mouse é atualizada no máximo uma vez por quadro (`requestAnimationFrame`). Nada roda quando a página não está visível.
- **Testes:**
  - os testes de `src/AuthGate.test.tsx` que procuram "Entrar" e "E-mail ou senha incorretos." passam a procurar os textos novos;
  - entram testes novos para o `401` sem `code` e para o `429`.

## O que não pode acontecer

- O formulário ficar difícil de ler ou de preencher por causa dos enfeites.
- A lanterna ou o brilho "lavarem" o papel e apagarem o texto.
- O rasgo atrasar o login em mais de 1s, ou acontecer quando o login falha.
- Um bloqueio do Netlify aparecer como "Ingresso não reconhecido".

## Decisões minhas (conferir)

- A hora no ingresso é atualizada a cada minuto enquanto a tela está aberta.
- O número de série é só enfeite: não é guardado nem tem significado.
- O `401` que não veio do nosso servidor mostra a mensagem genérica, e não uma mensagem específica sobre o Netlify.

## Fica para quem constrói

- Os valores exatos de CSS, tirados do modelo.
- Como estruturar o código da lanterna e do brilho: um hook pequeno ou uma função no próprio componente.
- A curva e a duração exatas do rasgo, dentro do limite de 1s.

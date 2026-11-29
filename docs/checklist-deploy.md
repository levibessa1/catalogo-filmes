# Checklist de deploy

**O push na `main` não publica o site.** Este projeto não está ligado ao GitHub no Netlify: a produção só muda quando alguém roda o deploy à mão.

## Antes

1. Estar na `main`, atualizada e sem mudanças pendentes:
   ```bash
   git checkout main && git pull && git status
   ```
2. Testes e build passando:
   ```bash
   npm test && npm run build
   ```
3. Visibilidade do site no Netlify: em *Project configuration → General → Visitor access*, a opção **Private** deve valer só para **Previews only**, nunca para **Production and previews**. Senão, quem não está logado no Netlify recebe `401` em todas as rotas, inclusive no `/api/login`.

## Publicar

```bash
npx netlify-cli deploy --prod
```

## Depois

1. O site responde `200`, e não `401` com uma página "Login Redirect":
   ```bash
   curl -s -o /dev/null -w "%{http_code}\n" https://catalogo-filmes-domus.netlify.app/
   ```
2. A versão nova está no ar: procure no JavaScript publicado um texto que só existe na versão nova. Por exemplo, para o login em forma de ingresso:
   ```bash
   U=https://catalogo-filmes-domus.netlify.app
   curl -s "$U/$(curl -s $U/ | grep -o 'assets/index-[^"]*\.js' | head -1)" | grep -c "Rasgando o canhoto"
   ```
3. O login recusa com a resposta do próprio app (`code: "credentials"`), e não com a do Netlify:
   ```bash
   curl -s -X POST https://catalogo-filmes-domus.netlify.app/api/login \
     -H 'Content-Type: application/json' -d '{"email":"teste@exemplo.com","password":"x"}'
   ```
   O esperado é `{"error":"E-mail ou senha incorretos","code":"credentials"}`. São no máximo 5 tentativas a cada 3 minutos por IP.
4. Abra no celular, fora da rede de casa, e entre de verdade.

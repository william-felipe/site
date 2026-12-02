# site

Página particular com as minhas aplicações web, publicada no Cloudflare
(Worker só de arquivos estáticos `william-apps`, ver `wrangler.jsonc`) e
protegida pelo Cloudflare Access (só eu entro).

## Como funciona

- `pagina/` é publicada como está: página inicial, estilo, `_headers` e
  `robots.txt` (sem indexação).
- `pagina/aplicacoes.json` lista as aplicações e o endereço de cada uma.
  Aplicação com `"url": null` aparece como "Em breve". O campo opcional
  `downloads` lista os executáveis (`sistema` e `arquivo`, relativo à `url`)
  que o build da aplicação publica, e vira um botão "Baixar" para cada um.
- Cada aplicação tem o **seu próprio Worker** no Cloudflare, ligado ao
  repositório dela: a cada push no branch principal o Cloudflare compila e
  publica a versão nova. Não há GitHub Actions nem token envolvidos.

## Configuração no Cloudflare

- **Build command:** vazio
- **Deploy command:** `npx wrangler deploy`

Para adicionar uma aplicação: crie o Worker dela (ligado ao repositório),
ative o Cloudflare Access no endereço `workers.dev` e acrescente a entrada em
`pagina/aplicacoes.json`.

# site

Página particular com as minhas aplicações web, publicada no Cloudflare
(Worker só de arquivos estáticos, `wrangler.jsonc`) e protegida pelo
Cloudflare Access (só eu entro).

## Como funciona

- `pagina/` é a página inicial (HTML/CSS puro).
- `aplicacoes.json` lista as aplicações: repositório no GitHub e nome do
  pacote web anexado às releases (ex.: `holistico-web.zip`).
- `construir.py` monta `dist/`: copia a página e, para cada aplicação, baixa o
  pacote da **release mais recente** e o extrai em `dist/<id>/`. Aplicação sem
  release ou sem pacote aparece como "Em breve".

Para adicionar uma aplicação, acrescente uma entrada em `aplicacoes.json` e faça
a release dela anexar o pacote web (um `.zip` com o `index.html` na raiz).

## Configuração no Cloudflare (Workers & Pages)

- **Build command:** `python3 construir.py`
- **Deploy command:** `npx wrangler deploy` (publica o `dist/`, ver
  `wrangler.jsonc`)
- **Variável de build (Encrypt):** `GITHUB_TOKEN`: token *fine-grained* do
  GitHub com acesso só de leitura a **Contents** nos repositórios das
  aplicações (eles são privados).
- **Deploy hook:** criado no Worker em *Settings › Builds › Deploy Hooks*. A URL vai para
  o secret `CLOUDFLARE_DEPLOY_HOOK` de cada repositório de aplicação, que a
  chama ao publicar uma release. Assim o site é reconstruído sozinho.

## Testar localmente

```sh
GITHUB_TOKEN=... python3 construir.py
python3 -m http.server -d dist 8000
```

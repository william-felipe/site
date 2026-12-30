# site

Página particular com as minhas aplicações web, publicada no Cloudflare
(Worker só de arquivos estáticos `william-apps`, ver `wrangler.jsonc`) e
protegida pelo Cloudflare Access (só eu entro).

## Como funciona

- `pagina/` é publicada como está: página inicial (Bootstrap 5, tema escuro),
  estilo, `_headers` e `robots.txt` (sem indexação).
- `pagina/vendor/` guarda o Bootstrap 5.3.9 e o Bootstrap Icons 1.13.2 (com as
  licenças), servidos pelo próprio site, sem CDN de terceiros.
- `pagina/aplicacoes.json` lista as aplicações e o endereço de cada uma.
  Aplicação com `"url": null` aparece como "Em breve". O campo opcional
  `downloads` lista os executáveis (`sistema` e `arquivo`, relativo à `url`)
  que o build da aplicação publica, e vira um botão de download para cada um.
  O campo `icone` (da aplicação e de cada download) é o nome de um ícone do
  [Bootstrap Icons](https://icons.getbootstrap.com/), sem o prefixo `bi-`.
  O campo opcional `planejamento` (caminho deste site, ex.:
  `tarefas.html#designio`) vira o botão **Planejamento**, que abre a página de
  Tarefas já na aplicação: cada cartão das Tarefas tem como âncora o nome sem
  acentos, em minúsculas e com hífens.
- Cada aplicação tem o **seu próprio Worker** no Cloudflare, ligado ao
  repositório dela: a cada push no branch principal o Cloudflare compila e
  publica a versão nova. Não há GitHub Actions nem token envolvidos.

## Sair e log de acessos

- O botão **Sair** é um link para `/cdn-cgi/access/logout`, que encerra a
  sessão do Cloudflare Access.
- `pagina/acessos.html` mostra os logins registrados pelo Access. Os dados vêm
  de `/api/acessos`, servido por `src/index.js`: o Worker confere o token do
  Access (assinatura, emissor e AUD) e só então consulta a API do Cloudflare
  (`/accounts/{id}/access/logs/access_requests`).
- Variáveis no painel do Worker (*Settings › Variables and Secrets*; o
  `keep_vars` do `wrangler.jsonc` evita que o deploy as apague):
  - `TEAM_DOMAIN` (texto): o nome do time do Zero Trust, ex.: `felipe-william`;
  - `POLICY_AUD` (texto): o *Application Audience (AUD) Tag* da aplicação
    `william-apps` no Access;
  - `CF_API_TOKEN` (secret): token da API com permissão de leitura
    *Access: Audit Logs*.

## Tarefas

- `pagina/tarefas.html` mostra a lista de tarefas para criar as aplicações do
  levantamento de requisitos, com o progresso de cada uma.
- A lista fica em `pagina/tarefas.json` (aplicação › fases › tarefas). Para
  marcar uma tarefa como feita, troque `"feito": false` por `true` e faça o
  push; para acrescentar uma, inclua `{ "texto": "...", "feito": false }` na
  fase certa.

## Designer de Interfaces

- `pagina/designer/` é o editor, aberto em `/designer/`: `index.html` abre o
  modo usado da última vez, `egui.html` (janelas), `ratatui.html` (terminal) ou
  `site.html` (sites com Bootstrap).
- Modo site (`site.html`): monta páginas com componentes do Bootstrap 5.3
  (barra de navegação, destaque/jumbotron, carrossel, card e grade de cards,
  recursos, preços, depoimentos, galeria, sanfona, expandir/collapse, abas,
  janela modal, painel lateral, menu suspenso, formulário, alerta, tabela,
  lista e outros), organizados em seções, linhas e colunas. A prévia é um
  iframe com o Bootstrap de verdade (computador, tablet e celular; F5 testa as
  interações). Várias páginas por projeto, aparência do site (modo escuro, cor
  principal, fonte, cantos, CSS extra) e exportação para HTML (uma página ou
  `.zip` com todas; a primeira vira `index.html`). O projeto é `forms` de
  páginas com `controls` aninhados e `app: "site-designer"`; usa as mesmas abas
  de projeto e a mesma nuvem dos outros modos.
- Ícones do Bootstrap (Bootstrap Icons 1.13.2, MIT) no modo site: galeria com
  busca em português ou inglês (`icones/bootstrap-icons.json` tem os nomes; a
  fonte vem do CDN), campos de ícone em card, botão, título, alerta, recursos,
  barra de navegação e redes sociais do rodapé, e `@nome` dentro dos textos. O
  HTML exportado só inclui a folha de ícones quando usa algum.
- Display flex: componente Caixa flex e opção "conteúdo lado a lado" na Seção e
  na Coluna (direção, distribuição, alinhamento, espaço, quebra, dividir por
  igual, empilhar no celular). Botão adicionado depois de outro botão vai para o
  lado dele; Editar › Pôr lado a lado com o próximo (Ctrl+Shift+F).
- Divisor horizontal ou vertical (cor, espessura, estilo, comprimento, texto no
  meio) e linha vertical entre as colunas de uma Linha.
- Painéis de app (as peças do layout do Holístico): cabeçalho do app, abas com
  ícones, grade de cartões, cartão com título e link, cartão com número grande
  (situação, variação, anel, linha ou cápsulas), anéis de progresso (um dentro
  do outro), tendência de 7 dias (linha, barras ou cápsulas, com média e cor
  pela faixa do valor), medidor por faixas, número com meta, barra em partes,
  lista com marca (letra, ícone ou data) e círculo de marcar, pílulas, seletor
  de mês, busca arredondada, números lado a lado, metas com trilho, destaque
  com gradiente, botão em pílula e barra de baixo. No HTML exportado, um script
  pequeno faz o círculo de marcar, as pílulas, as abas e o seletor de mês
  funcionarem. Modelo de página "Painel de app".
- Os mesmos painéis de app estão no egui e no ratatui (categoria "Painéis
  (app)", 15 widgets do AppHeader ao AppBottomBar, com os itens escritos do
  mesmo jeito do modo site e o modelo de tela "Painel de app"). No egui, o
  código gerado desenha cada painel com funções `ap_*` (Painter) que vão junto
  no arquivo; a lista guarda o que foi marcado num `Vec<bool>`, e as abas, as
  pílulas, a barra de baixo e o mês guardam o que foi escolhido. No ratatui, os
  painéis viram linhas e spans iguais à prévia, célula por célula; os anéis
  viram barras de meta, e a lista, as pílulas, as abas, a barra de baixo e o
  mês respondem a clique e às setas.
- Temas prontos na Aparência (os mesmos do Holístico, mais "Saúde clara"),
  com todas as cores, fundo da página, fundo dos cartões, texto, títulos,
  bordas, estilo e canto dos cartões e fundo com efeito.
  Os três arquivos vêm do projeto original, com o meta `robots` a mais. O
  `egui.html` tem também mudanças feitas aqui: TableLayout e "Formulário"
  (rótulos e campos alinhados em tabela), TextAlign nos campos e Font Size do
  formulário herdado pelos controles, a Faixa de opções (Ribbon, no estilo do
  Office: abas no topo e grupos de botões com o nome embaixo), abas da
  TabControl à esquerda ou à direita, com ícones (`@icone Texto`) e a opção
  de mostrar só os ícones e o contêiner Expander (seção
  colapsável, que vira acordeão quando empilhada com Dock Top), uma sintaxe
  única de itens para ToolStrip, StatusStrip e Faixa de opções (`[Texto]` =
  caixa de texto, `[v Texto]` = combo, `[x] Texto` = caixa de seleção,
  `[progress N]`, `@a @b` = fileira de ícones, prefixos `>` direita, `*` ligado,
  `~` desabilitado, `^` grande), a Faixa de opções sem abas (só os grupos, em 1
  a 4 linhas, com ou sem nome dos grupos), estilo em todos os controles (cor e
  espessura da borda, cantos, opacidade, fonte monoespaçada, sublinhado,
  tachado) e Arquivo › "Gerar site (HTML + Bootstrap)": página com Bootstrap
  pelo CDN, em layout responsivo (Dock vira cabeçalho, rodapé e barras
  laterais; os controles soltos viram `.row`/`.col-md-N`) ou em posições
  fixas. Um controle novo solto num contêiner menor que ele é encolhido para
  caber. As abas (TabControl) podem ficar em cima, embaixo, à esquerda ou
  à direita, nos estilos Padrão, Pasta (aba ativa ligada à página, com cantos
  arredondados), Pílulas e Sublinhado, com alinhamento, tamanho e cores
  próprias; o Expander tem a opção Sanfona (abrir uma seção fecha as outras do
  mesmo contêiner) e alinhamento do título; CheckBox, RadioButton, GroupBox e
  outros ganharam alinhamento, e o painel de propriedades esconde as opções que
  não fazem nada no controle escolhido. Arquivo › "Pacote para IA" baixa um
  .zip com `spec.json` (hierarquia, posições, textos, estilos resolvidos e o
  conteúdo de cada aba), `prompt.md` (instruções para um LLM, com a escolha
  entre manter o estilo do designer ou uniformizar com o padrão do framework),
  `spec.md` e uma PNG de cada tela e de cada estado escondido: cada aba, cada
  aba da Faixa de opções, cada menu aberto e cada seção expansível fechada
  (o zip é montado no navegador, sem compressão). O `ratatui.html` também ganhou aqui a
  TableLayout e o "Formulário" (no código gerado viram `Layout` com
  `Constraint` e a função `celula`) o Expander (seção colapsável) e
  abas verticais no Tabs (à esquerda ou à direita), a mesma sintaxe de itens
  na StatusBar e os estilos Sublinhado e Tachado, as abas embaixo e os estilos
  Pasta, Pílulas e Sublinhado no Tabs, a Sanfona no Expander, o alinhamento no
  Checkbox, o mesmo Pacote para IA (com `texto/`, cada estado em texto puro) e a
  tabela de dados na Table (`TabelaDados` no código: teclas n, e/Enter, Del, /, f,
  1-9 e PgUp/PgDn, e clique nos botões, no cabeçalho e no rodapé). Ao trocar um desses arquivos por uma
  versão nova do projeto original, essas mudanças precisam ser refeitas.
- Projetos abertos: os dois editores têm abas de projeto em cima (egui e
  ratatui juntos). Novo e Abrir abrem numa aba nova; um arquivo da nuvem que
  já está aberto só troca para a aba dele. Clicar numa aba do outro tipo abre o
  outro editor. Fechar (× ou Arquivo › Fechar projeto) pergunta só se houver
  alterações não salvas; Arquivo › Excluir projeto fecha a aba e apaga o
  projeto do navegador e, se marcado, da nuvem. Dois cliques na aba renomeiam,
  arrastar reordena e o botão direito tem Fechar os outros. Fica tudo no
  `localStorage` (`ud-ws-v1` e `ud-doc-<id>`); o projeto de cada modo da versão
  anterior vira uma aba na primeira vez.
- Navegador da nuvem: clique numa pasta entra, um clique num arquivo seleciona
  e dois cliques (ou Enter) abrem; filtro por nome, ordem por nome ou data,
  renomear e criar pasta na própria lista, excluir com confirmação na linha
  (fecha as abas do arquivo excluído) e arrastar para uma pasta move.
  Teclado: setas, Enter, Backspace (pasta acima), F2 e Delete.
- Tabela de dados (DataGridView no egui, Table no ratatui, e no HTML): busca,
  filtro por coluna, ordenação pelo cabeçalho, páginas e botões para adicionar,
  editar e excluir linhas (com confirmação), cada um ligado ou desligado em
  "Tabela de dados". Não usa biblioteca externa: no egui e no ratatui o código
  gerado traz `TabelaDados`; no HTML é Bootstrap com um script próprio pequeno.
- Formatação nos campos do egui: negrito, itálico, sublinhado e tachado valem
  também em TextBox, DateTimePicker, ComboBox, ListBox e CheckedListBox (função
  `formato_campo`). O negrito usa a fonte `negrito.ttf` ao lado do programa (ou
  em `fontes/` ou `assets/`); sem ela, o texto sai só com a cor forte. O arquivo
  é `pagina/designer/fontes/negrito.ttf` (Liberation Sans Bold, licença SIL OFL,
  em `LICENSE-negrito.txt`) e pode ser baixado na janela do código gerado.
- Símbolos no modo egui: o botão Ω nos campos de texto das propriedades abre a
  mesma galeria de símbolos Unicode e emoji do ratatui, com "Meus símbolos"
  guardados no projeto (`symbols`), e insere na posição do cursor.
- Ícones no modo egui: o campo Ícone abre uma galeria com prévia, busca e
  filtro por pacote, e importa SVG do usuário (guardados no projeto, em
  `icons`). Os pacotes do repositório `iconografo` ficam em
  `pagina/designer/icones/` (`iconografo.json`, da pasta `pack/compativel` ou
  `versoes-antigas/pack-geogebra/compativel`, e `designio.json`, da pasta
  `designio/svg` mais os ícones de programa de `designio/arquivos`). Para atualizá-los:
  `python3 ferramentas/icones_iconografo.py /caminho/do/iconografo`. No código
  egui gerado, esses ícones vão embutidos como constantes e usam
  `egui_extras` com a feature `svg`.
- Ícones no modo ratatui: no terminal o ícone é um caractere, então a galeria
  (botão ☺ nos campos de texto das propriedades e "Inserir ícone" no editor de
  itens) insere símbolos Unicode, emoji, ícones Nerd Font ou caracteres do
  usuário (guardados no projeto, em `glyphs`). A fonte
  `pagina/designer/fontes/simbolos-nerd-font.woff2` (subconjunto da Symbols
  Nerd Font Mono, licença em `LICENSE-nerd-fonts.txt`) e a lista
  `pagina/designer/icones/nerd-font.json` são geradas por
  `python3 ferramentas/nerd_font.py SymbolsNerdFontMono-Regular.ttf glyphnames.json`.
- A API fica em `/api/designer/*` (`src/interfaces.js`): é a mesma API do
  `lib/files.js` original, que usava D1, reescrita para o bucket R2
  `forms-designer` (binding `PROJETOS`). Arquivos em
  `interfaces/{e-mail}/{caminho}`, pastas vazias como `interfaces/{e-mail}/{pasta}/`.
  Toda chamada confere o token do Access, e cada e-mail só vê os seus arquivos.
- Projetos da versão anterior (Forms Designer, `designer/{e-mail}/{id}.json`)
  vão sozinhos para a pasta "Forms Designer" na primeira vez que a lista é aberta.

## Desígnio

- O Desígnio (CAD de modelagem plana) é uma aplicação separada, com o seu próprio
  Worker `designio` ligado ao repositório `william-felipe/designio`, em
  `https://designio.felipe-william.workers.dev/`. É o mesmo programa do computador
  compilado para o navegador (WebAssembly).
- Os arquivos (moldes `.mvt`, exportações DXF/PDF/PLT/SVG, imagens) ficam no bucket R2
  `designio-arquivos` (binding `ARQUIVOS`), em pastas, pela API `/api/arquivos/*` do
  Worker dele, que confere o token do Access. No programa: *Arquivo › Arquivos na nuvem*.
- O planejamento dele está em `pagina/tarefas.json` (resumo do `docs/roteiro.md` do
  repositório `designio`).
- Configuração (bucket, Worker, Access e `ACCESS_AUD`): `docs/web.md` do repositório
  `designio`.

## Configuração no Cloudflare

- **Build command:** vazio (o `src/index.js` não precisa de build)
- **Deploy command:** `npx wrangler deploy`

Para adicionar uma aplicação: crie o Worker dela (ligado ao repositório),
ative o Cloudflare Access no endereço `workers.dev` e acrescente a entrada em
`pagina/aplicacoes.json`.

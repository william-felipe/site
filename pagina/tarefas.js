// Página de tarefas: mostra tarefas.json (aplicação › fases › tarefas) com o
// progresso de cada uma. Para marcar uma tarefa como feita, troque
// "feito": false por true no tarefas.json e faça o push.
const projetos = document.getElementById("projetos");

function el(tag, classe, texto) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

function icone(nome, extra = "") {
  const i = el("i", `bi bi-${nome} ${extra}`.trim());
  i.setAttribute("aria-hidden", "true");
  return i;
}

function progresso(feitas, total) {
  const pct = total ? Math.round((feitas / total) * 100) : 0;
  const barra = el("div", "progress progresso");
  barra.setAttribute("role", "progressbar");
  barra.setAttribute("aria-valuemin", "0");
  barra.setAttribute("aria-valuemax", "100");
  barra.setAttribute("aria-valuenow", String(pct));
  barra.setAttribute("aria-label", `${feitas} de ${total} tarefas feitas`);
  const cheio = el("div", "progress-bar");
  cheio.style.width = `${pct}%`;
  barra.append(cheio);
  return barra;
}

function contar(tarefas) {
  return [tarefas.filter((t) => t.feito).length, tarefas.length];
}

function fase(f) {
  const [feitas, total] = contar(f.tarefas);
  const caixa = el("details", "fase");
  if (feitas < total) caixa.open = true;
  const titulo = el("summary", "d-flex align-items-center gap-2 py-2");
  titulo.append(
    el("span", "fw-semibold", f.nome),
    el("span", `badge ms-auto ${feitas === total ? "text-bg-success" : "text-bg-secondary"}`, `${feitas}/${total}`),
  );
  const lista = el("ul", "list-unstyled mb-2 ms-1");
  for (const t of f.tarefas) {
    const item = el("li", `d-flex gap-2 py-1 tarefa${t.feito ? " feita" : ""}`);
    item.append(
      icone(t.feito ? "check-circle-fill" : "circle", t.feito ? "text-verde" : "text-body-secondary"),
      el("span", "", t.texto),
    );
    lista.append(item);
  }
  caixa.append(titulo, lista);
  return caixa;
}

function ancora(nome) {
  return nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function projeto(p) {
  const todas = p.fases.flatMap((f) => f.tarefas);
  const [feitas, total] = contar(todas);
  const cartao = el("article", "card cartao");
  // Âncora (tarefas.html#designio): o nome sem acentos, em minúsculas e com hífens.
  cartao.id = ancora(p.nome);
  const corpo = el("div", "card-body");
  const titulo = el("h2", "card-title h4 d-flex align-items-center gap-2");
  titulo.append(icone(p.icone ?? "app", "icone"), el("span", "", p.nome));
  const linha = el("div", "d-flex align-items-center gap-3 mb-3");
  linha.append(progresso(feitas, total), el("span", "small text-body-secondary text-nowrap", `${feitas} de ${total}`));
  corpo.append(titulo, el("p", "card-text", p.resumo ?? ""), linha);
  for (const f of p.fases) corpo.append(fase(f));
  cartao.append(corpo);
  return cartao;
}

fetch("tarefas.json", { cache: "no-store" })
  .then((r) => r.json())
  .then((lista) => {
    projetos.replaceChildren(...lista.map(projeto));
    // Veio de um link para uma aplicação (ex.: o botão Planejamento do Desígnio): rola até ela.
    const alvo = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (alvo) {
      alvo.classList.add("destacado");
      alvo.scrollIntoView({ block: "start" });
    }
  })
  .catch(() => {
    projetos.innerHTML =
      '<div class="alert alert-danger"><i class="bi bi-exclamation-triangle-fill me-2"></i>Não foi possível carregar as tarefas.</div>';
  });

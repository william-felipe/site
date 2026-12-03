// Página "Log de acessos": lê /api/acessos (o Worker confere o login e busca
// o log na API do Cloudflare) e monta a tabela.
const linhas = document.getElementById("linhas");
const aviso = document.getElementById("aviso");
const resumo = document.getElementById("resumo");
const limite = document.getElementById("limite");

const METODOS = { onetimepin: "Código por e-mail", google: "Google", github: "GitHub" };

const formatoData = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "medium" });

function celula(texto, classe = "") {
  const td = document.createElement("td");
  td.textContent = texto ?? "—";
  if (classe) td.className = classe;
  return td;
}

function resultado(permitido) {
  const td = document.createElement("td");
  const badge = document.createElement("span");
  const icone = document.createElement("i");
  icone.setAttribute("aria-hidden", "true");
  if (permitido === true) {
    badge.className = "badge text-bg-success";
    icone.className = "bi bi-check-circle-fill me-1";
    badge.append(icone, "Permitido");
  } else if (permitido === false) {
    badge.className = "badge text-bg-danger";
    icone.className = "bi bi-x-octagon-fill me-1";
    badge.append(icone, "Negado");
  } else {
    badge.className = "badge text-bg-secondary";
    badge.textContent = "?";
  }
  td.append(badge);
  return td;
}

function mostrarAviso(mensagem) {
  aviso.innerHTML = "";
  const div = document.createElement("div");
  div.className = "alert alert-warning d-flex gap-2";
  const i = document.createElement("i");
  i.className = "bi bi-exclamation-triangle-fill";
  i.setAttribute("aria-hidden", "true");
  div.append(i, mensagem);
  aviso.append(div);
}

async function carregar() {
  aviso.innerHTML = "";
  resumo.textContent = "Carregando…";
  try {
    const r = await fetch(`/api/acessos?limite=${limite.value}`, { cache: "no-store" });
    const dados = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(dados.erro ?? `HTTP ${r.status}`);
    linhas.replaceChildren();
    for (const a of dados.acessos) {
      const tr = document.createElement("tr");
      tr.append(
        celula(a.data ? formatoData.format(new Date(a.data)) : null),
        resultado(a.permitido),
        celula(a.email),
        celula(a.aplicacao),
        celula(a.ip, "font-monospace small"),
        celula(METODOS[a.metodo] ?? a.metodo),
      );
      if (a.ray) tr.title = `Ray ID: ${a.ray}`;
      linhas.append(tr);
    }
    if (!dados.acessos.length) {
      const tr = document.createElement("tr");
      tr.append(celula("Nenhum acesso registrado.", "text-body-secondary"));
      tr.firstChild.colSpan = 6;
      linhas.append(tr);
    }
    const negados = dados.acessos.filter((a) => a.permitido === false).length;
    resumo.textContent = `${dados.acessos.length} acesso(s)` + (negados ? ` · ${negados} negado(s)` : "");
  } catch (erro) {
    linhas.replaceChildren();
    resumo.textContent = "";
    mostrarAviso(`Não foi possível carregar o log: ${erro.message}`);
  }
}

document.getElementById("atualizar").addEventListener("click", carregar);
limite.addEventListener("change", carregar);
carregar();

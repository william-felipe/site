// Barra do topo: mostra quem está logado. O botão "Sair" é um link comum para
// /cdn-cgi/access/logout, que encerra a sessão do Cloudflare Access.
fetch("/api/eu", { cache: "no-store" })
  .then((r) => (r.ok ? r.json() : null))
  .then((eu) => {
    const alvo = document.getElementById("usuario");
    if (alvo && eu?.email) {
      alvo.textContent = eu.email;
      alvo.closest(".usuario")?.removeAttribute("hidden");
    }
  })
  .catch(() => {});

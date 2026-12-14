// Worker do site: os arquivos de pagina/ são servidos direto pelo Cloudflare;
// este código só roda nos caminhos que não são arquivos, como a API abaixo.
//
//   GET /api/eu       → e-mail de quem está logado
//   GET /api/acessos  → últimos acessos registrados pelo Cloudflare Access
//   /api/designer/*   → arquivos do Designer de Interfaces no R2 (src/interfaces.js)
//
// Toda chamada da API confere o token do Cloudflare Access (cabeçalho
// Cf-Access-Jwt-Assertion): assinatura, emissor (o seu team domain) e público
// (o AUD da aplicação). Se algo faltar ou não bater, responde 401/503; nunca
// devolve o log sem essa verificação, mesmo que o Access seja desligado.
//
// Variáveis (Worker › Settings › Variables and Secrets):
//   TEAM_DOMAIN   texto  ex.: felipe-william (ou felipe-william.cloudflareaccess.com)
//   POLICY_AUD    texto  "Application Audience (AUD) Tag" da aplicação no Access
//   CF_API_TOKEN  secret token da API com permissão "Access: Audit Logs" (leitura)
//   ACCOUNT_ID    texto  definido no wrangler.jsonc

import { interfacesApi } from "./interfaces.js";

const CERTS_TTL_MS = 60 * 60 * 1000;
let certsCache = { origem: null, chaves: null, validade: 0 };

function json(dados, status = 200) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

class ErroHttp extends Error {
  constructor(status, mensagem) {
    super(mensagem);
    this.status = status;
  }
}

export function origemDoTime(teamDomain) {
  const nome = String(teamDomain ?? "")
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/\.cloudflareaccess\.com$/, "");
  if (!/^[a-z0-9-]+$/i.test(nome)) return null;
  return `https://${nome}.cloudflareaccess.com`;
}

function base64UrlParaBytes(texto) {
  const b64 = texto.replace(/-/g, "+").replace(/_/g, "/");
  const binario = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(binario, (c) => c.charCodeAt(0));
}

function decodificarJson(parte) {
  return JSON.parse(new TextDecoder().decode(base64UrlParaBytes(parte)));
}

async function chavesPublicas(origem) {
  const agora = Date.now();
  if (certsCache.origem === origem && certsCache.validade > agora) return certsCache.chaves;
  const resposta = await fetch(`${origem}/cdn-cgi/access/certs`);
  if (!resposta.ok) throw new ErroHttp(503, "não foi possível obter as chaves do Access");
  const { keys } = await resposta.json();
  certsCache = { origem, chaves: keys ?? [], validade: agora + CERTS_TTL_MS };
  return certsCache.chaves;
}

/** Confere o JWT do Access e devolve o conteúdo (e-mail etc.). */
export async function verificarAcesso(request, env) {
  const origem = origemDoTime(env.TEAM_DOMAIN);
  if (!origem || !env.POLICY_AUD) {
    throw new ErroHttp(503, "TEAM_DOMAIN e POLICY_AUD não configurados no Worker");
  }
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token) throw new ErroHttp(401, "sem token do Cloudflare Access");
  const partes = token.split(".");
  if (partes.length !== 3) throw new ErroHttp(401, "token malformado");

  let cabecalho, conteudo;
  try {
    cabecalho = decodificarJson(partes[0]);
    conteudo = decodificarJson(partes[1]);
  } catch {
    throw new ErroHttp(401, "token malformado");
  }
  if (cabecalho.alg !== "RS256") throw new ErroHttp(401, "algoritmo não aceito");

  const jwk = (await chavesPublicas(origem)).find((k) => k.kid === cabecalho.kid);
  if (!jwk) throw new ErroHttp(401, "chave do token desconhecida");
  const chave = await crypto.subtle.importKey(
    "jwk",
    { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true },
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const valido = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    chave,
    base64UrlParaBytes(partes[2]),
    new TextEncoder().encode(`${partes[0]}.${partes[1]}`),
  );
  if (!valido) throw new ErroHttp(401, "assinatura inválida");

  const agora = Math.floor(Date.now() / 1000);
  const publicos = Array.isArray(conteudo.aud) ? conteudo.aud : [conteudo.aud];
  if (conteudo.iss !== origem) throw new ErroHttp(401, "emissor inválido");
  if (!publicos.includes(env.POLICY_AUD)) throw new ErroHttp(401, "público inválido");
  if (typeof conteudo.exp !== "number" || conteudo.exp < agora) throw new ErroHttp(401, "token expirado");
  if (typeof conteudo.nbf === "number" && conteudo.nbf > agora + 60) throw new ErroHttp(401, "token ainda não válido");
  return conteudo;
}

async function listarAcessos(env, limite) {
  if (!env.CF_API_TOKEN || !env.ACCOUNT_ID) {
    throw new ErroHttp(503, "CF_API_TOKEN ou ACCOUNT_ID não configurados no Worker");
  }
  const url = new URL(
    `https://api.cloudflare.com/client/v4/accounts/${env.ACCOUNT_ID}/access/logs/access_requests`,
  );
  url.searchParams.set("limit", String(limite));
  url.searchParams.set("direction", "desc");
  const resposta = await fetch(url, { headers: { Authorization: `Bearer ${env.CF_API_TOKEN}` } });
  const corpo = await resposta.json().catch(() => ({}));
  if (!resposta.ok || corpo.success === false) {
    const motivo = corpo.errors?.[0]?.message ?? `HTTP ${resposta.status}`;
    throw new ErroHttp(502, `a API do Cloudflare recusou: ${motivo}`);
  }
  return (corpo.result ?? []).map((r) => ({
    data: r.created_at ?? null,
    email: r.user_email ?? null,
    aplicacao: r.app_domain ?? null,
    ip: r.ip_address ?? null,
    permitido: r.allowed ?? null,
    acao: r.action ?? null,
    metodo: r.connection ?? null,
    ray: r.ray_id ?? null,
  }));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/designer/")) {
      return interfacesApi(request, env, verificarAcesso, url.pathname.slice("/api/designer/".length));
    }
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    if (request.method !== "GET") return json({ erro: "método não permitido" }, 405);
    try {
      const identidade = await verificarAcesso(request, env);
      if (url.pathname === "/api/eu") return json({ email: identidade.email ?? null });
      if (url.pathname === "/api/acessos") {
        const pedido = Number.parseInt(url.searchParams.get("limite") ?? "50", 10);
        const limite = Math.min(Math.max(Number.isFinite(pedido) ? pedido : 50, 1), 200);
        return json({ email: identidade.email ?? null, acessos: await listarAcessos(env, limite) });
      }
      return json({ erro: "não encontrado" }, 404);
    } catch (erro) {
      if (erro instanceof ErroHttp) return json({ erro: erro.message }, erro.status);
      return json({ erro: "erro interno" }, 500);
    }
  },
};

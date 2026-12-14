// API do Forms Designer (pagina/designer/), no lugar do servidor em Rust do
// projeto original. Mesmas rotas e respostas, sob /designer/api:
//
//   GET    /health                 { ok, register: false, invite: false }
//   GET    /me                     { user }  (e-mail do Cloudflare Access)
//   GET    /projects               lista [{ id, name, rev, created, updated, forms, size }]
//   POST   /projects               { name, data } cria
//   GET    /projects/{id}          projeto completo ({ ...meta, data })
//   PUT    /projects/{id}          { data, name?, rev } salva; 409 se rev não for a atual
//   PATCH  /projects/{id}          { name } renomeia
//   DELETE /projects/{id}          exclui
//
// Não há contas nem senhas: quem chega aqui já passou pelo Cloudflare Access
// e o token dele é conferido antes de qualquer rota (verificarAcesso). Cada
// e-mail tem os seus projetos, guardados no bucket R2 ligado como PROJETOS:
//   designer/{e-mail}/{id}.json   corpo = { ...meta, data }
//   customMetadata = meta (para listar sem baixar os projetos)
// As gravações usam a etag do objeto: duas gravações ao mesmo tempo não
// passam por cima uma da outra.

const MAX_BYTES = 25 * 1024 * 1024;
const MAX_PROJETOS = 500;

class ErroApi extends Error {
  constructor(status, mensagem, extra) {
    super(mensagem);
    this.status = status;
    this.extra = extra;
  }
}

function resposta(dados, status = 200) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

const agora = () => Math.floor(Date.now() / 1000);

function novoId() {
  const b = crypto.getRandomValues(new Uint8Array(12));
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

const idValido = (id) => /^[0-9a-f]{24}$/.test(id);

function limparNome(nome) {
  const n = [...String(nome ?? "").trim()].filter((c) => !/\p{Cc}/u.test(c)).slice(0, 80).join("");
  return n || "Sem nome";
}

function contarTelas(data) {
  const forms = data?.forms;
  if (!Array.isArray(forms)) throw new ErroApi(400, "projeto inválido: falta a lista de formulários");
  if (!forms.length) throw new ErroApi(400, "projeto sem formulários");
  return forms.length;
}

async function lerCorpo(request) {
  const texto = await request.text();
  if (texto.length > MAX_BYTES + 4096) throw new ErroApi(413, "projeto grande demais");
  try {
    return JSON.parse(texto);
  } catch {
    throw new ErroApi(400, "JSON inválido");
  }
}

function metaParaR2(meta) {
  return Object.fromEntries(Object.entries(meta).map(([k, v]) => [k, String(v)]));
}

function metaDoR2(m) {
  return {
    id: m.id,
    name: m.name,
    rev: Number(m.rev),
    created: Number(m.created),
    updated: Number(m.updated),
    forms: Number(m.forms),
    size: Number(m.size),
  };
}

async function gravar(bucket, chave, meta, data, condicao) {
  const corpo = JSON.stringify({ ...meta, data });
  const r = await bucket.put(chave, corpo, {
    httpMetadata: { contentType: "application/json" },
    customMetadata: metaParaR2(meta),
    ...(condicao ? { onlyIf: condicao } : {}),
  });
  if (r === null) throw new ErroApi(409, "o projeto foi alterado em outro lugar", { rev: meta.rev - 1 });
  return meta;
}

async function listar(bucket, prefixo) {
  const lista = [];
  let cursor;
  do {
    const pagina = await bucket.list({ prefix: prefixo, cursor, include: ["customMetadata"] });
    for (const o of pagina.objects) if (o.customMetadata?.id) lista.push(metaDoR2(o.customMetadata));
    cursor = pagina.truncated ? pagina.cursor : undefined;
  } while (cursor);
  return lista.sort((a, b) => b.updated - a.updated);
}

async function ler(bucket, chave) {
  const o = await bucket.get(chave);
  if (!o) throw new ErroApi(404, "projeto não encontrado");
  return { objeto: o, projeto: await o.json() };
}

export async function designerApi(request, env, verificarAcesso, caminho) {
  try {
    if (caminho === "/health" && request.method === "GET") {
      return resposta({ ok: true, register: false, invite: false });
    }
    const identidade = await verificarAcesso(request, env).catch((e) => {
      throw new ErroApi(e.status ?? 401, e.message);
    });
    const email = String(identidade.email ?? "").toLowerCase();
    if (!email) throw new ErroApi(401, "o token do Access não tem e-mail");
    if (caminho === "/me" && request.method === "GET") return resposta({ user: email });

    const bucket = env.PROJETOS;
    if (!bucket) throw new ErroApi(503, "bucket R2 PROJETOS não ligado ao Worker");
    const prefixo = `designer/${encodeURIComponent(email)}/`;

    if (caminho === "/projects") {
      if (request.method === "GET") return resposta(await listar(bucket, prefixo));
      if (request.method === "POST") {
        const corpo = await lerCorpo(request);
        const forms = contarTelas(corpo.data);
        if ((await listar(bucket, prefixo)).length >= MAX_PROJETOS) {
          throw new ErroApi(403, "limite de projetos atingido");
        }
        const t = agora();
        const size = JSON.stringify(corpo.data).length;
        if (size > MAX_BYTES) throw new ErroApi(413, "projeto grande demais");
        const meta = { id: novoId(), name: limparNome(corpo.name), rev: 1, created: t, updated: t, forms, size };
        await gravar(bucket, `${prefixo}${meta.id}.json`, meta, corpo.data, { etagDoesNotMatch: "*" });
        return resposta(meta, 201);
      }
      throw new ErroApi(405, "método não permitido");
    }

    const m = caminho.match(/^\/projects\/([^/]+)$/);
    if (!m) throw new ErroApi(404, "rota não encontrada");
    const id = m[1];
    if (!idValido(id)) throw new ErroApi(404, "projeto não encontrado");
    const chave = `${prefixo}${id}.json`;

    if (request.method === "GET") return resposta((await ler(bucket, chave)).projeto);

    if (request.method === "DELETE") {
      if (!(await bucket.head(chave))) throw new ErroApi(404, "projeto não encontrado");
      await bucket.delete(chave);
      return resposta({ ok: true });
    }

    if (request.method === "PUT") {
      const corpo = await lerCorpo(request);
      const forms = contarTelas(corpo.data);
      const size = JSON.stringify(corpo.data).length;
      if (size > MAX_BYTES) throw new ErroApi(413, "projeto grande demais");
      const atual = await bucket.head(chave);
      if (!atual) throw new ErroApi(404, "projeto não encontrado");
      const cur = metaDoR2(atual.customMetadata);
      if (corpo.rev !== null && corpo.rev !== undefined && Number(corpo.rev) !== cur.rev) {
        throw new ErroApi(409, "o projeto foi alterado em outro lugar", { rev: cur.rev, updated: cur.updated });
      }
      const meta = {
        ...cur,
        name: corpo.name == null ? cur.name : limparNome(corpo.name),
        rev: cur.rev + 1,
        updated: agora(),
        forms,
        size,
      };
      return resposta(await gravar(bucket, chave, meta, corpo.data, { etagMatches: atual.etag }));
    }

    if (request.method === "PATCH") {
      const corpo = await lerCorpo(request);
      const { objeto, projeto } = await ler(bucket, chave);
      const { data, ...resto } = projeto;
      const meta = { ...metaDoR2(resto), name: limparNome(corpo.name) };
      if (data && typeof data === "object") data.name = meta.name;
      return resposta(await gravar(bucket, chave, meta, data, { etagMatches: objeto.etag }));
    }

    throw new ErroApi(405, "método não permitido");
  } catch (erro) {
    if (erro instanceof ErroApi) return resposta({ error: erro.message, ...(erro.extra ?? {}) }, erro.status);
    return resposta({ error: "erro interno" }, 500);
  }
}

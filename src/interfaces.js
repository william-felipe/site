// API de arquivos do Designer de Interfaces (pagina/designer/), em /api/designer.
//
// É a mesma API do lib/files.js do projeto original (feito para o Cloudflare
// Pages com D1), reescrita para o bucket R2 que o site já usa (binding
// PROJETOS). Mesmas rotas, regras de nome e respostas:
//
//   GET    /ping                      -> { ok, user }
//   GET    /list?prefix=pasta/        -> { prefix, folders[], files[] }
//   GET    /file?path=pasta/arquivo   -> { path, updated_at, doc }
//   PUT    /file?path=pasta/arquivo   body { doc, base?, force? } -> { path, updated_at }
//   DELETE /file?path=pasta/arquivo
//   POST   /folder?path=pasta/nova/   -> cria pasta vazia
//   DELETE /folder?path=pasta/        -> apaga a pasta e tudo dentro
//   POST   /move                      body { from, to } (pasta termina em "/")
//
// No R2, cada usuário (e-mail do Cloudflare Access) tem a sua área:
//   interfaces/{e-mail}/{caminho}     um arquivo (o JSON do editor)
//   interfaces/{e-mail}/{pasta}/      marcador de pasta vazia
// customMetadata guarda updated_at e kind (egui ou ratatui), para listar sem
// baixar os arquivos. As gravações usam a etag: duas ao mesmo tempo não passam
// uma por cima da outra.
//
// Projetos da versão anterior (designer/{e-mail}/{id}.json, PR #7) são movidos
// para a pasta "Forms Designer" na primeira listagem da raiz.

const MAX_BYTES = 1_000_000;
const PASTA_ANTIGOS = "Forms Designer";

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });

class HttpError extends Error {
  constructor(status, message, extra) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

const SEGMENT = /^[\p{L}\p{N} _.()\-]{1,80}$/u;

/** Normaliza um caminho; `folder` garante a barra no fim ("" é a raiz). */
function clean(raw, folder = false) {
  let p = String(raw ?? "").normalize("NFC").replace(/\\/g, "/").replace(/\/+/g, "/").replace(/^\//, "");
  const segs = p.split("/").filter(Boolean);
  for (const s of segs) {
    if (s === "." || s === ".." || s.trim() !== s || !SEGMENT.test(s)) {
      throw new HttpError(400, `Nome inválido: "${s}". Use letras, números, espaço, ponto, hífen, sublinhado ou parênteses.`);
    }
  }
  p = segs.join("/");
  if (folder && p) p += "/";
  if (p.length > 300) throw new HttpError(400, "Caminho longo demais.");
  return p;
}

function filePath(raw) {
  const p = clean(raw);
  if (!p) throw new HttpError(400, "Informe o nome do arquivo.");
  return p;
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, "Corpo JSON inválido.");
  }
}

// projeto com telas/janelas ({ forms: [...] }) ou tela do editor antigo ({ widgets: [...] })
const valido = (doc) => Array.isArray(doc.forms) || Array.isArray(doc.widgets);
const tipo = (doc) => (doc.app === "site-designer" ? "site" : doc.app === "ratatui-designer" || Array.isArray(doc.widgets) ? "ratatui" : "egui");

const agora = () => new Date().toISOString();

/** Todos os objetos sob um prefixo do R2 (com customMetadata). */
async function todos(bucket, prefixo) {
  const lista = [];
  let cursor;
  do {
    const pg = await bucket.list({ prefix: prefixo, cursor, include: ["customMetadata"] });
    lista.push(...pg.objects);
    cursor = pg.truncated ? pg.cursor : undefined;
  } while (cursor);
  return lista;
}

async function prefixUsed(bucket, key) {
  return (await bucket.list({ prefix: key, limit: 1 })).objects.length > 0;
}

async function gravar(bucket, key, texto, meta, condicao) {
  const r = await bucket.put(key, texto, {
    httpMetadata: { contentType: "application/json" },
    customMetadata: meta,
    ...(condicao ? { onlyIf: condicao } : {}),
  });
  if (r === null) {
    const cur = await bucket.head(key);
    throw new HttpError(409, "A tela foi alterada na nuvem depois que você a abriu.", {
      updated_at: cur?.customMetadata?.updated_at,
    });
  }
}

async function copiar(bucket, de, para, meta) {
  const o = await bucket.get(de);
  if (!o) return;
  await bucket.put(para, await o.arrayBuffer(), {
    httpMetadata: o.httpMetadata,
    customMetadata: { ...(o.customMetadata ?? {}), ...(meta ?? {}) },
  });
  await bucket.delete(de);
}

function nomeSeguro(nome) {
  const n = [...String(nome ?? "").normalize("NFC")]
    .map((c) => (/[\p{L}\p{N} _.()\-]/u.test(c) ? c : "-"))
    .join("")
    .trim()
    .slice(0, 70)
    .trim();
  return n && n !== "." && n !== ".." ? n : "Projeto";
}

async function migrarAntigos(bucket, email, base) {
  const antigos = await todos(bucket, `designer/${encodeURIComponent(email)}/`);
  for (const o of antigos) {
    const obj = await bucket.get(o.key);
    if (!obj) continue;
    let projeto;
    try {
      projeto = await obj.json();
    } catch {
      continue;
    }
    const doc = projeto?.data;
    if (!doc || typeof doc !== "object" || !valido(doc)) continue;
    const nome = nomeSeguro(projeto.name);
    let destino = `${PASTA_ANTIGOS}/${nome}`;
    for (let i = 2; (await bucket.head(base + destino)) || (await prefixUsed(bucket, `${base}${destino}/`)); i++) {
      destino = `${PASTA_ANTIGOS}/${nome} (${i})`;
    }
    const quando = projeto.updated ? new Date(projeto.updated * 1000).toISOString() : agora();
    await bucket.put(base + destino, JSON.stringify(doc), {
      httpMetadata: { contentType: "application/json" },
      customMetadata: { updated_at: quando, kind: tipo(doc) },
    });
    await bucket.delete(o.key);
  }
}

async function list(bucket, base, prefix) {
  const folders = new Map();
  const files = [];
  for (const o of await todos(bucket, base + prefix)) {
    const path = o.key.slice(base.length);
    const marker = path.endsWith("/");
    const rest = path.slice(prefix.length);
    if (!rest) continue; // o marcador da própria pasta
    const updated_at = o.customMetadata?.updated_at ?? o.uploaded.toISOString();
    const i = rest.indexOf("/");
    if (i >= 0) {
      const name = rest.slice(0, i);
      const f = folders.get(name) || { name, path: prefix + name + "/", count: 0, updated_at: "" };
      if (!marker) f.count++;
      if (updated_at > f.updated_at) f.updated_at = updated_at;
      folders.set(name, f);
    } else if (!marker) {
      const kind = o.customMetadata?.kind;
      files.push({ name: rest, path, updated_at, size: o.size, ...(kind ? { kind } : {}) });
    }
  }
  const byName = (a, b) => a.name.localeCompare(b.name, "pt-BR", { numeric: true, sensitivity: "base" });
  return { prefix, folders: [...folders.values()].sort(byName), files: files.sort(byName) };
}

async function handle(request, env, email, route) {
  const bucket = env.PROJETOS;
  if (!bucket) throw new HttpError(500, "Bucket R2 não ligado ao Worker (binding PROJETOS).");
  const base = `interfaces/${encodeURIComponent(email)}/`;
  const url = new URL(request.url);
  const q = (k) => url.searchParams.get(k);
  const m = request.method;

  if (route === "ping" && m === "GET") return json({ ok: true, user: email });

  if (route === "list" && m === "GET") {
    const prefix = clean(q("prefix"), true);
    if (!prefix) await migrarAntigos(bucket, email, base);
    return json(await list(bucket, base, prefix));
  }

  if (route === "file") {
    const path = filePath(q("path"));
    const key = base + path;
    if (m === "GET") {
      const o = await bucket.get(key);
      if (!o) throw new HttpError(404, "Arquivo não encontrado.");
      return json({ path, updated_at: o.customMetadata?.updated_at ?? o.uploaded.toISOString(), doc: await o.json() });
    }
    if (m === "PUT") {
      const body = await readJson(request);
      const doc = body?.doc;
      if (!doc || typeof doc !== "object" || !valido(doc)) throw new HttpError(400, "Layout inválido.");
      const text = JSON.stringify(doc);
      if (new TextEncoder().encode(text).length > MAX_BYTES) throw new HttpError(413, "Arquivo grande demais (máx. 1 MB).");
      const cur = await bucket.head(key);
      const curAt = cur?.customMetadata?.updated_at ?? cur?.uploaded.toISOString();
      if (cur && !body.force && body.base !== curAt) {
        throw new HttpError(409, "A tela foi alterada na nuvem depois que você a abriu.", { updated_at: curAt });
      }
      if (await prefixUsed(bucket, key + "/")) throw new HttpError(409, "Já existe uma pasta com esse nome.");
      let t = agora();
      if (cur && t <= curAt) t = new Date(Date.parse(curAt) + 1).toISOString();
      await gravar(bucket, key, text, { updated_at: t, kind: tipo(doc) },
        cur ? { etagMatches: cur.etag } : { etagDoesNotMatch: "*" });
      return json({ path, updated_at: t });
    }
    if (m === "DELETE") {
      await bucket.delete(key);
      return json({ ok: true });
    }
  }

  if (route === "folder") {
    const path = clean(q("path"), true);
    if (!path) throw new HttpError(400, "Informe o nome da pasta.");
    if (m === "POST") {
      if (await bucket.head(base + path.slice(0, -1))) throw new HttpError(409, "Já existe um arquivo com esse nome.");
      if (!(await bucket.head(base + path))) {
        await bucket.put(base + path, "", { customMetadata: { updated_at: agora() } });
      }
      return json({ ok: true, path });
    }
    if (m === "DELETE") {
      const chaves = (await todos(bucket, base + path)).map((o) => o.key);
      for (let i = 0; i < chaves.length; i += 1000) await bucket.delete(chaves.slice(i, i + 1000));
      return json({ ok: true, deleted: chaves.length });
    }
  }

  if (route === "move" && m === "POST") {
    const body = await readJson(request);
    const isFolder = String(body?.from || "").endsWith("/");
    const from = isFolder ? clean(body.from, true) : filePath(body?.from);
    const to = isFolder ? clean(body?.to, true) : filePath(body?.to);
    if (!from || !to) throw new HttpError(400, "Origem e destino são obrigatórios.");
    if (from === to) return json({ ok: true, path: to });
    if (isFolder) {
      if (to.startsWith(from)) throw new HttpError(400, "Não dá para mover uma pasta para dentro dela mesma.");
      if ((await prefixUsed(bucket, base + to)) || (await bucket.head(base + to.slice(0, -1)))) {
        throw new HttpError(409, "Já existe algo com esse nome no destino.");
      }
      for (const o of await todos(bucket, base + from)) {
        await copiar(bucket, o.key, base + to + o.key.slice((base + from).length));
      }
    } else {
      if (!(await bucket.head(base + from))) throw new HttpError(404, "Arquivo não encontrado.");
      if ((await bucket.head(base + to)) || (await prefixUsed(bucket, base + to + "/"))) {
        throw new HttpError(409, "Já existe algo com esse nome no destino.");
      }
      await copiar(bucket, base + from, base + to, { updated_at: agora() });
    }
    return json({ ok: true, path: to });
  }

  throw new HttpError(404, "Rota não encontrada.");
}

/** `route` é o resto do caminho depois de /api/designer/ (ex.: "list"). */
export async function interfacesApi(request, env, verificarAcesso, route) {
  try {
    let identidade;
    try {
      identidade = await verificarAcesso(request, env);
    } catch (e) {
      throw new HttpError(e.status ?? 403, `Acesso negado: ${e.message}`);
    }
    const email = String(identidade.email ?? "").toLowerCase();
    if (!email) throw new HttpError(403, "Acesso negado: o token do Access não tem e-mail.");
    return await handle(request, env, email, route);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message, ...(e.extra || {}) }, e.status);
    console.error(e);
    return json({ error: "Erro interno." }, 500);
  }
}

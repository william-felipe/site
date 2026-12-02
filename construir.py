#!/usr/bin/env python3
"""Monta o site em dist/ com a versão mais recente de cada aplicação.

É o comando de build do Cloudflare Pages (`python3 construir.py`, pasta de
saída `dist`). Para cada aplicação de aplicacoes.json, baixa o pacote web
anexado à release mais recente do repositório no GitHub e o extrai em
dist/<id>/. A página inicial lê dist/aplicacoes.json para mostrar a versão
de cada uma.

Repositórios privados precisam de um token do GitHub na variável de ambiente
GITHUB_TOKEN (fine-grained, só leitura de "Contents" nos repositórios das
aplicações). Se uma aplicação não tiver release ou pacote, ela aparece como
"em breve" e o build continua.

Só usa a biblioteca padrão do Python.
"""

from __future__ import annotations

import io
import json
import os
import shutil
import sys
import tempfile
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
PAGINA = RAIZ / "pagina"
DIST = RAIZ / "dist"
API = "https://api.github.com"


def requisitar(url: str, aceitar: str) -> bytes:
    pedido = urllib.request.Request(url, headers={
        "Accept": aceitar,
        "User-Agent": "site-pessoal-build",
        "X-GitHub-Api-Version": "2022-11-28",
    })
    token = os.environ.get("GITHUB_TOKEN")
    if token:
        # Não redirecionável: o download do anexo é redirecionado para um
        # endereço assinado que recusa um segundo cabeçalho de autenticação.
        pedido.add_unredirected_header("Authorization", f"Bearer {token}")
    with urllib.request.urlopen(pedido, timeout=120) as resposta:
        return resposta.read()


def extrair(conteudo: bytes, destino: Path) -> None:
    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp).resolve()
        with zipfile.ZipFile(io.BytesIO(conteudo)) as pacote:
            for nome in pacote.namelist():
                alvo = (tmp_path / nome).resolve()
                if not alvo.is_relative_to(tmp_path):
                    raise ValueError(f"caminho inválido no pacote: {nome}")
            pacote.extractall(tmp_path)
        raiz = tmp_path
        # Aceita o pacote com uma pasta única por fora (ex.: dist/index.html).
        itens = list(raiz.iterdir())
        if not (raiz / "index.html").exists() and len(itens) == 1 and itens[0].is_dir():
            raiz = itens[0]
        if not (raiz / "index.html").exists():
            raise ValueError("o pacote não tem index.html")
        shutil.copytree(raiz, destino)


def montar_aplicacao(app: dict) -> dict:
    estado = {k: app[k] for k in ("id", "nome", "descricao")}
    estado.update(disponivel=False, versao=None, publicada_em=None)
    repo, pacote = app["repositorio"], app["pacote"]
    try:
        release = json.loads(requisitar(
            f"{API}/repos/{repo}/releases/latest", "application/vnd.github+json"))
        anexo = next((a for a in release.get("assets", []) if a["name"] == pacote), None)
        if anexo is None:
            raise LookupError(f"a release {release.get('tag_name')} não tem {pacote}")
        conteudo = requisitar(anexo["url"], "application/octet-stream")
        extrair(conteudo, DIST / app["id"])
    except urllib.error.HTTPError as erro:
        motivo = "sem release publicada (ou sem acesso)" if erro.code == 404 else f"HTTP {erro.code}"
        print(f"aviso: {app['nome']}: {motivo}", file=sys.stderr)
        return estado
    except Exception as erro:  # noqa: BLE001 — uma aplicação não derruba o site
        print(f"aviso: {app['nome']}: {erro}", file=sys.stderr)
        return estado
    estado.update(disponivel=True, versao=release["tag_name"],
                  publicada_em=release.get("published_at"))
    print(f"{app['nome']}: {release['tag_name']}")
    return estado


def main() -> int:
    if DIST.exists():
        shutil.rmtree(DIST)
    shutil.copytree(PAGINA, DIST)
    if not os.environ.get("GITHUB_TOKEN"):
        print("aviso: GITHUB_TOKEN não definido; repositórios privados vão falhar",
              file=sys.stderr)
    aplicacoes = json.loads((RAIZ / "aplicacoes.json").read_text(encoding="utf-8"))
    estados = [montar_aplicacao(app) for app in aplicacoes]
    (DIST / "aplicacoes.json").write_text(
        json.dumps(estados, ensure_ascii=False, indent=2), encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""Gera os pacotes de ícones do designer a partir de um clone do repositório iconografo.

Uso: python3 ferramentas/icones_iconografo.py /caminho/do/iconografo

Escreve pagina/designer/icones/iconografo.json (pasta pack/compativel, cores fixas; nas
versões novas do iconografo ela fica em versoes-antigas/pack-geogebra/compativel)
e pagina/designer/icones/designio.json (designio/svg: temável, segue a cor do texto;
o código gerado usa a versão de cores fixas para fundo escuro, svg/escuro). O pacote do
Desígnio também leva o ícone do programa e os dos arquivos .mvt e .mvm (designio/arquivos).
"""
import json, re, sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
SAIDA = RAIZ / 'pagina' / 'designer' / 'icones'


def enxugar(svg: str) -> str:
    svg = re.sub(r'<\?xml[^>]*\?>', '', svg)
    svg = re.sub(r'<!--.*?-->', '', svg, flags=re.S)
    svg = re.sub(r'>\s+<', '><', svg)
    svg = re.sub(r'\s+', ' ', svg)
    return svg.strip()


def chave(prefixo: str, nome: str) -> str:
    return prefixo + '-' + re.sub(r'[^\w-]+', '-', nome).strip('-')


def pasta_pack(repo: Path) -> Path:
    for p in (repo / 'pack', repo / 'versoes-antigas' / 'pack-geogebra'):
        if (p / 'pacote.json').exists():
            return p
    sys.exit('pacote.json do pack não encontrado')


def iconografo(repo: Path):
    pack = pasta_pack(repo)
    pac = json.loads((pack / 'pacote.json').read_text(encoding='utf-8'))
    nomes = {i['file']: i['name'] for i in pac.get('icons', [])}
    icones = []
    for f in sorted((pack / 'compativel').glob('*.svg')):
        icones.append({'id': chave('ig', f.stem), 'nome': nomes.get(f.stem, f.stem), 'grupo': '',
                       'svg': enxugar(f.read_text(encoding='utf-8'))})
    return {'pacote': 'iconografo', 'nome': 'Iconógrafo (pack)', 'icones': icones}


def designio(repo: Path):
    man = json.loads((repo / 'designio' / 'icones.json').read_text(encoding='utf-8'))
    estilo = None
    icones = []
    for i in man['icones']:
        tem = enxugar((repo / 'designio' / 'svg' / f"{i['id']}.svg").read_text(encoding='utf-8'))
        m = re.search(r'<style>(.*?)</style>', tem, flags=re.S)
        if m:
            if estilo is None:
                estilo = m.group(1)
            elif m.group(1) != estilo:
                sys.exit(f"estilo diferente em {i['id']}")
            tem = tem.replace(m.group(0), '')
        esc = enxugar((repo / 'designio' / 'svg' / 'escuro' / f"{i['id']}.svg").read_text(encoding='utf-8'))
        icones.append({'id': chave('ds', i['id'].replace('.', '-')), 'nome': i['rotulo'], 'grupo': i['grupo'],
                       'svg': tem, 'codigo': esc})
    extras = (('designio', 'Desígnio (programa)'), ('designio-escuro', 'Desígnio (programa, fundo escuro)'),
              ('mvt', 'Arquivo .mvt'), ('mvm', 'Arquivo .mvm'))
    for arq, nome in extras:
        f = repo / 'designio' / 'arquivos' / f'{arq}.svg'
        if f.exists():
            svg = enxugar(f.read_text(encoding='utf-8'))
            icones.append({'id': chave('ds', 'arquivo-' + arq), 'nome': nome, 'grupo': 'Programa e arquivos',
                           'svg': svg, 'codigo': svg, 'fixo': True})
    return {'pacote': 'designio', 'nome': 'Desígnio', 'estilo': estilo, 'temavel': True, 'icones': icones}


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    repo = Path(sys.argv[1])
    SAIDA.mkdir(parents=True, exist_ok=True)
    for nome, dados in (('iconografo', iconografo(repo)), ('designio', designio(repo))):
        alvo = SAIDA / f'{nome}.json'
        alvo.write_text(json.dumps(dados, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
        print(f"{alvo.relative_to(RAIZ)}: {len(dados['icones'])} ícones, {alvo.stat().st_size // 1024} KB")


if __name__ == '__main__':
    main()

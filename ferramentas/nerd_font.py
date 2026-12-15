#!/usr/bin/env python3
"""Gera a fonte de símbolos Nerd Font (subconjunto) e a lista de glifos do modo ratatui.

Uso: python3 ferramentas/nerd_font.py SymbolsNerdFontMono-Regular.ttf glyphnames.json
(os dois arquivos vêm de https://github.com/ryanoasis/nerd-fonts, NerdFontsSymbolsOnly.zip
e glyphnames.json). Precisa do fonttools e do brotli (pip install fonttools brotli).

Escreve pagina/designer/fontes/simbolos-nerd-font.woff2 e pagina/designer/icones/nerd-font.json.
"""
import json, subprocess, sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
CONJUNTOS = {'cod': 'Codicons (VS Code)', 'oct': 'Octicons (GitHub)', 'fa': 'Font Awesome', 'fae': 'Font Awesome extra',
             'dev': 'Devicons (linguagens e ferramentas)', 'seti': 'Seti (tipos de arquivo)', 'weather': 'Clima',
             'linux': 'Sistemas e distribuições', 'pl': 'Powerline', 'ple': 'Powerline extra', 'custom': 'Outros'}


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    ttf, nomes = sys.argv[1], json.loads(Path(sys.argv[2]).read_text(encoding='utf-8'))
    glifos = []
    for k, v in nomes.items():
        if k == 'METADATA':
            continue
        cj = k.split('-')[0]
        cp = int(v['code'], 16)
        if cj in CONJUNTOS and 0xE000 <= cp <= 0xF8FF:
            glifos.append((cj, k.split('-', 1)[1], cp))
    glifos.sort()
    fonte = RAIZ / 'pagina' / 'designer' / 'fontes' / 'simbolos-nerd-font.woff2'
    fonte.parent.mkdir(parents=True, exist_ok=True)
    codigos = ','.join('U+%X' % c for c in sorted({g[2] for g in glifos}))
    subprocess.run(['pyftsubset', ttf, '--unicodes=' + codigos, '--flavor=woff2', '--output-file=' + str(fonte)], check=True)
    lista = RAIZ / 'pagina' / 'designer' / 'icones' / 'nerd-font.json'
    lista.parent.mkdir(parents=True, exist_ok=True)
    dados = {'versao': nomes.get('METADATA', {}).get('version', ''), 'conjuntos': CONJUNTOS,
             'glifos': [[cj, nome, '%x' % cp] for cj, nome, cp in glifos]}
    lista.write_text(json.dumps(dados, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'{len(glifos)} glifos · fonte {fonte.stat().st_size // 1024} KB · lista {lista.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()

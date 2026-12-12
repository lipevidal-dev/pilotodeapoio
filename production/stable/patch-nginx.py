#!/usr/bin/env python3
"""Overlays JS não podem herdar cache imutável de 7 dias dos chunks Angular."""
from __future__ import annotations

import sys
from pathlib import Path

OVERLAY_LOCATION = """
    # Overlays da versão estável — nunca cache imutável
    location ~* ^/(voos-planejamento(?:-v[\\w]+)?|editar-funcionario|layout-tabelas|licencas-admin|apao-alertas|folga-4|ff-display-v.*)\\.js$ {
        add_header Cache-Control "no-cache, no-store, must-revalidate";
        try_files $uri =404;
    }
""".rstrip() + "\n\n"

ANCHOR = "    # Cache para assets com hash no nome"


def patch(conf_path: Path) -> str:
    text = conf_path.read_text(encoding="utf-8")
    if "voos-planejamento(?:-v" in text or "voos-planejamento(?:-v[\\w]+)?" in text:
        print("nginx.conf already had overlay no-cache v14")
        return "unchanged"
    old = (
        'location ~* ^/(voos-planejamento|editar-funcionario|layout-tabelas|'
        'licencas-admin|apao-alertas|folga-4|ff-display-v.*)\\.js$'
    )
    new = (
        'location ~* ^/(voos-planejamento(?:-v[\\w]+)?|editar-funcionario|layout-tabelas|'
        'licencas-admin|apao-alertas|folga-4|ff-display-v.*)\\.js$'
    )
    if old in text:
        text = text.replace(old, new, 1)
        conf_path.write_text(text, encoding="utf-8")
        print("nginx.conf overlay regex updated for voos-planejamento-v*")
        return "updated"
    if ANCHOR not in text:
        raise SystemExit("nginx.conf: âncora de cache JS não encontrada")
    text = text.replace(ANCHOR, OVERLAY_LOCATION + ANCHOR, 1)
    conf_path.write_text(text, encoding="utf-8")
    print("nginx.conf patched with overlay no-cache")
    return "patched"


def main() -> None:
    conf_path = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/nginx-default.conf")
    patch(conf_path)


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Garante os scripts da versão estável em index.html sem remover o Angular."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
VERSION = (HERE / "VERSION").read_text(encoding="utf-8").strip()
MARKER = f"<!-- escala-stable:{VERSION} -->"


def load_scripts(manifest_path: Path) -> list[str]:
    data = json.loads(manifest_path.read_text(encoding="utf-8"))
    return [item["src"] for item in data["frontendScripts"]]


def strip_old_overlays(text: str) -> str:
    patterns = [
        r"\s*<!-- escala-stable:[^>]*-->",
        r'\s*<script src="editar-funcionario\.js[^"]*"></script>',
        r'\s*<script src="layout-tabelas\.js[^"]*"></script>',
        r'\s*<script src="licencas-admin\.js[^"]*"></script>',
        r'\s*<script src="apao-alertas\.js[^"]*"></script>',
        r'\s*<script src="folga-4\.js[^"]*"></script>',
        r'\s*<script src="folga-feriado\.js[^"]*"></script>',
        r'\s*<script src="ff-display-v[^"]*"></script>',
        r'\s*<script src="voos-planejamento(?:-v[^"]*)?\.js[^"]*"></script>',
    ]
    for pattern in patterns:
        text = re.sub(pattern, "", text)
    return text


def patch(index_path: Path, manifest_path: Path) -> str:
    scripts = load_scripts(manifest_path)
    text = index_path.read_text(encoding="utf-8")
    if "</body>" not in text:
        raise SystemExit("index.html sem </body>")
    text = strip_old_overlays(text)
    block = "\n" + MARKER + "\n" + "\n".join(f'<script src="{src}"></script>' for src in scripts) + "\n"
    text = text.replace("</body>", block + "</body>", 1)
    index_path.write_text(text, encoding="utf-8")
    return VERSION


def main() -> None:
    index_path = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/stable-index.html")
    manifest_path = Path(sys.argv[2] if len(sys.argv) > 2 else HERE / "manifest.json")
    version = patch(index_path, manifest_path)
    print(f"index.html patched with escala-stable:{version}")


if __name__ == "__main__":
    main()

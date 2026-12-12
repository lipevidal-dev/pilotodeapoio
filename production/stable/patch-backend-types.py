#!/usr/bin/env python3
"""Mapeia F4/FF no types compilado de produção, sem apagar FA/FANI/ADM."""
from __future__ import annotations

import sys
from pathlib import Path


def insert_prealloc(text: str) -> str:
    needle = '"FOLGA",'
    if '"F4"' in text and '"FF"' in text:
        return text
    if needle not in text:
        raise SystemExit("types: FOLGA não encontrado no Set de pré-alocação")
    extra = '"FOLGA",\n    "F4",\n    "FF",'
    if extra in text:
        return text
    return text.replace(needle, extra, 1)


def insert_switch(text: str) -> str:
    if 'case "F4":' in text and 'case "FF":' in text:
        return text
    old = '''        case "FOLGA":
            return "FOLGA";
        case "FS":'''
    new = '''        case "FOLGA":
            return "FOLGA";
        case "F4":
            return "FOLGA 4";
        case "FF":
            return "FOLGA FERIADO";
        case "FS":'''
    if old in text:
        return text.replace(old, new, 1)
    old2 = '        case "FOLGA":\n            return "FOLGA";'
    new2 = (
        '        case "FOLGA":\n            return "FOLGA";\n'
        '        case "F4":\n            return "FOLGA 4";\n'
        '        case "FF":\n            return "FOLGA FERIADO";'
    )
    if old2 in text and 'case "F4":' not in text:
        return text.replace(old2, new2, 1)
    return text


def patch(path: Path) -> str:
    text = path.read_text(encoding="utf-8")
    orig = text
    text = insert_prealloc(text)
    text = insert_switch(text)
    if text != orig:
        path.write_text(text, encoding="utf-8")
        print("manual-edit-types.js patched with F4/FF")
        return "patched"
    print("manual-edit-types.js already had F4/FF")
    return "unchanged"


def main() -> None:
    path = Path(sys.argv[1] if len(sys.argv) > 1 else "/app/dist/domain/schedule/manual-edit-types.js")
    patch(path)


if __name__ == "__main__":
    main()

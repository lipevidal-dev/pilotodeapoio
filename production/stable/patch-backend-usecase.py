#!/usr/bin/env python3
"""Move de célula reconhece F4 e FF no use-case compilado."""
from __future__ import annotations

import sys
from pathlib import Path

OLD = '''            else if (n === "FOLGA")
                moveType = "FOLGA";'''
NEW = '''            else if (n === "FOLGA 4" || n === "FOLGA4" || n === "F4")
                moveType = "F4";
            else if (n === "FOLGA FERIADO" || n === "FOLGAFERIADO" || n === "FF")
                moveType = "FF";
            else if (n === "FOLGA")
                moveType = "FOLGA";'''


def patch(path: Path) -> str:
    text = path.read_text(encoding="utf-8")
    if 'moveType = "FF"' in text:
        print("manual-schedule-edit.use-case.js already had FF move")
        return "unchanged"
    if OLD not in text:
        print("manual-schedule-edit.use-case.js: âncora de FOLGA não encontrada (ok se o fonte já divergiu)")
        return "skipped"
    path.write_text(text.replace(OLD, NEW, 1), encoding="utf-8")
    print("manual-schedule-edit.use-case.js patched with F4/FF move")
    return "patched"


def main() -> None:
    path = Path(sys.argv[1] if len(sys.argv) > 1 else "/app/dist/application/use-cases/manual-schedule-edit.use-case.js")
    patch(path)


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Insere F4/FF e coerce no DTO compilado de produção, sem apagar ADM/FCF/FA/notes."""
from __future__ import annotations

import re
import sys
from pathlib import Path

COERCE_FN = '''
function coerceManualAllocationType(value) {
    if (typeof value !== "string")
        return value;
    const n = value.normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toUpperCase().replace(/\\s+/g, " ").trim();
    if (n === "FF" || n === "FOLGA FERIADO" || n === "FOLGAFERIADO" || n.includes("FERIADO"))
        return "FF";
    if (n === "F4" || n === "FOLGA 4" || n === "FOLGA4")
        return "F4";
    return n;
}
'''.lstrip()


def insert_enum_values(text: str) -> str:
    if '"F4"' in text and '"FF"' in text:
        return text

    def add_after_folga(match: re.Match[str]) -> str:
        block = match.group(0)
        if '"F4"' not in block:
            block = block.replace('"FOLGA",', '"FOLGA",\n    "F4",', 1)
        if '"FF"' not in block:
            if '"F4"' in block:
                block = block.replace('"F4",', '"F4",\n    "FF",', 1)
            else:
                block = block.replace('"FOLGA",', '"FOLGA",\n    "FF",', 1)
        return block

    patched, count = re.subn(
        r'export const manualAllocationTypeSchema = z\.enum\(\[[\s\S]*?\]\)',
        add_after_folga,
        text,
        count=1,
    )
    if count == 0:
        raise SystemExit("dto: enum manualAllocationTypeSchema não encontrado")
    return patched


def wrap_preprocess(text: str) -> str:
    if "function coerceManualAllocationType" in text:
        return text
    if "export const manualAllocationTypeSchema = z.preprocess(" in text:
        return text
    needle = "export const manualAllocationTypeSchema = z.enum(["
    if needle not in text:
        raise SystemExit("dto: export do enum não encontrado")
    text = text.replace(needle, COERCE_FN + "export const manualAllocationTypeSchema = z.preprocess(\n    coerceManualAllocationType,\n    z.enum([", 1)
    text, count = re.subn(
        r"(export const manualAllocationTypeSchema = z\.preprocess\(\s*coerceManualAllocationType,\s*z\.enum\(\[[\s\S]*?\]\))",
        r"\1)",
        text,
        count=1,
    )
    if count == 0:
        raise SystemExit("dto: falha ao fechar z.preprocess")
    return text


def patch_date(text: str) -> str:
    if ".slice(0, 10)" in text:
        return text
    old = r"const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);"
    new = (
        'const dateSchema = z.string().transform((value) => String(value ?? "").trim().slice(0, 10))'
        ".pipe(z.string().regex(/^\\d{4}-\\d{2}-\\d{2}$/));"
    )
    if old not in text:
        raise SystemExit("dto: dateSchema original não encontrado")
    return text.replace(old, new, 1)


def patch(path: Path) -> str:
    text = path.read_text(encoding="utf-8")
    orig = text
    text = insert_enum_values(text)
    text = wrap_preprocess(text)
    text = patch_date(text)
    if text != orig:
        path.write_text(text, encoding="utf-8")
        print("manual-schedule-edit.dto.js patched with F4/FF coerce")
        return "patched"
    print("manual-schedule-edit.dto.js already had F4/FF coerce")
    return "unchanged"


def main() -> None:
    path = Path(sys.argv[1] if len(sys.argv) > 1 else "/app/dist/interfaces/http/dto/manual-schedule-edit.dto.js")
    patch(path)


if __name__ == "__main__":
    main()

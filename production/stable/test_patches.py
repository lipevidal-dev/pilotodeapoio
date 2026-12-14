#!/usr/bin/env python3
"""Testes locais dos patchers da camada estável — sem Docker."""
from __future__ import annotations

import shutil
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent


def assert_true(cond: bool, msg: str) -> None:
    if not cond:
        raise SystemExit(f"FAIL: {msg}")


def test_index() -> None:
    from patch_index import patch  # type: ignore

    work = Path(tempfile.mkdtemp())
    src = HERE / "fixtures" / "index.sample.html"
    dest = work / "index.html"
    shutil.copy(src, dest)
    patch(dest, HERE / "manifest.json")
    text = dest.read_text(encoding="utf-8")
    assert_true("main-G3IDYHYP.js" in text, "Angular main saiu do index")
    assert_true("escala-stable:2026.12.12" in text, "marcador ausente")
    assert_true("voos-planejamento-v16.js" in text, "voos ausente")
    assert_true("ff-display-v20261212.js" in text, "ff ausente")
    assert_true(text.count("voos-planejamento-v16.js") == 1, "voos duplicado")
    patch(dest, HERE / "manifest.json")
    text2 = dest.read_text(encoding="utf-8")
    assert_true(text2.count("ff-display-v20261212.js") == 1, "ff duplicou no reapply")
    shutil.rmtree(work)


def test_dto() -> None:
    import importlib.util

    spec = importlib.util.spec_from_file_location("patch_backend_dto", HERE / "patch-backend-dto.py")
    mod = importlib.util.module_from_spec(spec)
    assert spec.loader
    spec.loader.exec_module(mod)
    work = Path(tempfile.mkdtemp())
    dest = work / "dto.js"
    shutil.copy(HERE / "fixtures" / "manual-schedule-edit.dto.sample.js", dest)
    mod.patch(dest)
    text = dest.read_text(encoding="utf-8")
    assert_true('"ADM"' in text, "perdeu ADM")
    assert_true('"FCF"' in text, "perdeu FCF")
    assert_true('"FA"' in text, "perdeu FA")
    assert_true('"F4"' in text, "não inseriu F4")
    assert_true('"FF"' in text, "não inseriu FF")
    assert_true("coerceManualAllocationType" in text, "sem coerce")
    assert_true(".slice(0, 10)" in text, "sem slice de data")
    assert_true("z.preprocess(" in text, "sem preprocess")
    mod.patch(dest)
    text2 = dest.read_text(encoding="utf-8")
    assert_true(text2.count("function coerceManualAllocationType") == 1, "coerce duplicou")
    shutil.rmtree(work)


def test_types() -> None:
    import importlib.util

    spec = importlib.util.spec_from_file_location("patch_backend_types", HERE / "patch-backend-types.py")
    mod = importlib.util.module_from_spec(spec)
    assert spec.loader
    spec.loader.exec_module(mod)
    work = Path(tempfile.mkdtemp())
    dest = work / "types.js"
    shutil.copy(HERE / "fixtures" / "manual-edit-types.sample.js", dest)
    mod.patch(dest)
    text = dest.read_text(encoding="utf-8")
    assert_true('"F4"' in text, "types sem F4")
    assert_true('"FF"' in text, "types sem FF")
    assert_true("FOLGA FERIADO" in text, "types sem label FF")
    assert_true('"FA"' in text, "types perdeu FA")
    shutil.rmtree(work)


def test_nginx() -> None:
    import importlib.util

    spec = importlib.util.spec_from_file_location("patch_nginx", HERE / "patch-nginx.py")
    mod = importlib.util.module_from_spec(spec)
    assert spec.loader
    spec.loader.exec_module(mod)
    work = Path(tempfile.mkdtemp())
    dest = work / "default.conf"
    dest.write_text(
        "server {\n    # Cache para assets com hash no nome\n    location ~* \\.(?:js|css)$ {\n        expires 7d;\n    }\n}\n",
        encoding="utf-8",
    )
    mod.patch(dest)
    text = dest.read_text(encoding="utf-8")
    assert_true("Overlays da versão estável" in text, "nginx sem overlay")
    assert_true("voos-planejamento(?:-v" in text, "nginx sem cache-bust voos-v*")
    assert_true(text.find("Overlays da versão estável") < text.find("Cache para assets com hash"), "regex overlay precisa vir antes")
    first = dest.read_text(encoding="utf-8")
    mod.patch(dest)
    assert_true(dest.read_text(encoding="utf-8") == first, "nginx duplicou overlay no reapply")
    shutil.rmtree(work)


if __name__ == "__main__":
    import importlib.util
    import sys

    sys.path.insert(0, str(HERE))
    spec = importlib.util.spec_from_file_location("patch_index", HERE / "patch-index.py")
    mod = importlib.util.module_from_spec(spec)
    assert spec.loader
    spec.loader.exec_module(mod)
    sys.modules["patch_index"] = mod
    test_index()
    test_dto()
    test_types()
    test_nginx()
    print("test_patches.py ok")

from pathlib import Path

import pytest


@pytest.fixture
def approved_root(tmp_path: Path) -> Path:
    root = tmp_path / "approved"
    root.mkdir()
    (root / "notes.txt").write_text("AIVA test file", encoding="utf-8")
    folder = root / "photos"
    folder.mkdir()
    (folder / "image.txt").write_text("sample", encoding="utf-8")
    return root

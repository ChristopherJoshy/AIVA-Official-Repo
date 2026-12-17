import os
import subprocess
from pathlib import Path

import pytest

from aiva_control.files import FileAccessError, ReadOnlyFiles


def test_planner_store_cannot_be_shared_as_root_or_child(approved_root):
    folder = approved_root / '.planner'
    backup = folder / 'backup'
    backup.mkdir(parents=True)
    (backup / 'planner.sqlite3').write_bytes(b'private')
    files = ReadOnlyFiles((approved_root, folder, backup), private=folder)
    assert [item['id'] for item in files.list_roots()] == ['root-1']
    assert {row['name'] for row in files.browse('root-1')['entries']} == {'notes.txt', 'photos'}
    for root, name in [('root-1', '.planner/backup/planner.sqlite3'), ('root-3', 'planner.sqlite3')]:
        with pytest.raises(FileAccessError):
            files.resolve_download(root, name)


def test_browse_only_lists_regular_visible_files(approved_root: Path, tmp_path: Path) -> None:
    (approved_root / ".secret").write_text("hidden", encoding="utf-8")
    external = tmp_path / "outside.txt"
    external.write_text("private", encoding="utf-8")
    try:
        (approved_root / "escape.txt").symlink_to(external)
    except (OSError, NotImplementedError):
        pass

    service = ReadOnlyFiles((approved_root,))
    result = service.browse("root-1")
    names = {entry["name"] for entry in result["entries"]}
    assert names == {"notes.txt", "photos"}
    with pytest.raises(FileAccessError):
        service.resolve_download("root-1", ".secret")


def test_resolve_blocks_parent_absolute_and_drive_paths(approved_root: Path) -> None:
    service = ReadOnlyFiles((approved_root,))
    for path in ("../outside.txt", "photos/../../outside.txt", "/Windows/win.ini", "C:/Windows/win.ini"):
        with pytest.raises(FileAccessError):
            service.resolve("root-1", path)


def test_resolve_blocks_symlink_escape(approved_root: Path, tmp_path: Path) -> None:
    outside = tmp_path / "outside.txt"
    outside.write_text("private", encoding="utf-8")
    link = approved_root / "link.txt"
    try:
        link.symlink_to(outside)
    except (OSError, NotImplementedError):
        pytest.skip("Symlinks are unavailable for this user")
    service = ReadOnlyFiles((approved_root,))
    with pytest.raises(FileAccessError):
        service.resolve_download("root-1", "link.txt")


def test_download_resolves_only_regular_files(approved_root: Path) -> None:
    service = ReadOnlyFiles((approved_root,))
    assert service.resolve_download("root-1", "notes.txt").read_text(encoding="utf-8") == "AIVA test file"
    with pytest.raises(FileAccessError):
        service.resolve_download("root-1", "photos")


@pytest.mark.skipif(os.name != "nt", reason="Windows junctions only")
def test_windows_junction_is_neither_listed_nor_downloadable(approved_root: Path, tmp_path: Path) -> None:
    outside = tmp_path / "outside"
    outside.mkdir()
    (outside / "private.txt").write_text("private", encoding="utf-8")
    junction = approved_root / "junction"
    subprocess.run(["cmd.exe", "/d", "/c", "mklink", "/J", str(junction), str(outside)], check=True, capture_output=True)
    try:
        service = ReadOnlyFiles((approved_root,))
        assert "junction" not in {entry["name"] for entry in service.browse("root-1")["entries"]}
        with pytest.raises(FileAccessError):
            service.resolve_download("root-1", "junction/private.txt")
    finally:
        junction.rmdir()

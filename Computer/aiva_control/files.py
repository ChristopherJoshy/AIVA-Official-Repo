from __future__ import annotations

import os
import stat
from dataclasses import dataclass
from pathlib import Path

_HIDDEN = getattr(stat, "FILE_ATTRIBUTE_HIDDEN", 0x2)
_REPARSE_POINT = getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 0x400)


class FileAccessError(Exception):
    """A requested path is missing or outside the configured read-only roots."""


@dataclass(frozen=True)
class FileRoot:
    id: str
    name: str
    path: Path


class ReadOnlyFiles:
    def __init__(self, configured_roots: tuple[Path, ...], *, private: Path | None = None) -> None:
        self.private = private.resolve() if private else None
        self.roots: list[FileRoot] = []
        for index, configured in enumerate(configured_roots, start=1):
            try:
                resolved = configured.expanduser().resolve(strict=True)
            except (OSError, RuntimeError):
                continue
            if not resolved.is_dir() or (self.private and resolved.is_relative_to(self.private)):
                continue
            self.roots.append(FileRoot(f"root-{index}", configured.name or "Approved folder", resolved))

    def list_roots(self) -> list[dict[str, str]]:
        return [{"id": root.id, "name": root.name} for root in self.roots]

    def resolve(self, root_id: str, relative_path: str = "") -> Path:
        """Check every component before resolving the final path so links cannot hide in a parent."""
        root = next((item for item in self.roots if item.id == root_id), None)
        if root is None:
            raise FileAccessError("Approved folder was not found")
        raw = relative_path.replace("\\", "/")
        if "\x00" in raw or ":" in raw or raw.startswith("/"):
            raise FileAccessError("Absolute paths are not allowed")
        segments = [segment for segment in raw.split("/") if segment not in {"", "."}]
        if any(segment.startswith(".") or (os.name == "nt" and segment.endswith((".", " "))) for segment in segments):
            raise FileAccessError("Invalid path segment")
        try:
            if root.path.resolve(strict=True) != root.path:
                raise ValueError("Approved folder moved")
            candidate = root.path
            for segment in segments:
                candidate = candidate / segment
                info = candidate.lstat()
                attributes = getattr(info, "st_file_attributes", 0)
                if attributes & _HIDDEN:
                    raise ValueError("Hidden entries are not shared")
                if stat.S_ISLNK(info.st_mode) or attributes & _REPARSE_POINT:
                    raise ValueError("Links are not permitted inside approved folders")
            resolved = candidate.resolve(strict=True)
            resolved.relative_to(root.path)
            if self.private and resolved.is_relative_to(self.private):
                raise ValueError('Private application data')
        except (OSError, RuntimeError, ValueError):
            raise FileAccessError("Path is missing or outside the approved folder") from None
        return candidate

    @staticmethod
    def _visible_entry(entry: os.DirEntry[str], parent: str) -> dict[str, object] | None:
        if entry.name.startswith("."):
            return None
        try:
            info = entry.stat(follow_symlinks=False)
        except OSError:
            return None
        attributes = getattr(info, "st_file_attributes", 0)
        if entry.is_symlink() or attributes & (_REPARSE_POINT | _HIDDEN):
            return None
        is_directory = stat.S_ISDIR(info.st_mode)
        if not is_directory and not stat.S_ISREG(info.st_mode):
            return None
        return {
            "name": entry.name,
            "path": f"{parent}/{entry.name}".strip("/"),
            "kind": "folder" if is_directory else "file",
            "size": None if is_directory else info.st_size,
            "modified_at": info.st_mtime,
        }

    def browse(self, root_id: str, relative_path: str = "", *, offset: int = 0, limit: int = 200) -> dict[str, object]:
        directory = self.resolve(root_id, relative_path)
        if not directory.is_dir():
            raise FileAccessError("The selected path is not a folder")
        parent = relative_path.replace("\\", "/").strip("/")
        entries: list[dict[str, object]] = []
        try:
            with os.scandir(directory) as iterator:
                for entry in iterator:
                    if self.private and directory == self.private.parent and Path(entry.path) == self.private:
                        continue
                    item = self._visible_entry(entry, parent)
                    if item is not None:
                        entries.append(item)
        except OSError:
            raise FileAccessError("The approved folder cannot be read") from None
        entries.sort(key=lambda item: (item["kind"] != "folder", str(item["name"]).casefold()))
        return {
            "root_id": root_id,
            "path": parent,
            "offset": offset,
            "limit": limit,
            "total": len(entries),
            "entries": entries[offset : offset + limit],
        }

    def resolve_download(self, root_id: str, relative_path: str) -> Path:
        target = self.resolve(root_id, relative_path)
        if not target.is_file():
            raise FileAccessError("The selected item is not a regular file")
        return target

#!/usr/bin/env python3
from __future__ import annotations

import subprocess
import sys
from pathlib import Path


def main() -> int:
    root = Path(__file__).resolve().parent
    lint_script = root / "scripts" / "aiva_lint.py"
    if not lint_script.is_file():
        print("Error: scripts/aiva_lint.py not found.", file=sys.stderr)
        return 1

    print("1/2 Installing cross-platform AIVA pre-commit and pre-push git hooks...")
    rc = subprocess.call([sys.executable, str(lint_script), "--repo", str(root), "--init-hooks"])
    if rc != 0:
        return rc

    print("2/2 Running repository structure & hygiene check...")
    rc_lint = subprocess.call([sys.executable, str(lint_script), "--repo", str(root), "--structure-only"])
    if rc_lint == 0:
        print("AIVA setup complete (Linux/Windows/macOS + OpenCode ready)!")
        print("Remember to work on your `<folder>-<username>` branch.")
    return rc_lint


if __name__ == "__main__":
    sys.exit(main())

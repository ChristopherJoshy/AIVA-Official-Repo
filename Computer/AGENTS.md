# AIVA Computer

Inherits `/AGENTS.md`. Windows HTTPS agent and bundled same-origin reference controller.

From `Computer/` in an activated Python 3.11+ environment:

```powershell
python -m pip install -e ".[dev,browser]"
python -m pytest
python tests/browser_smoke.py
.\Start-Aiva.ps1 -LocalOnly
```

Keep LAN transport HTTPS-only, pairing and management laptop-local, files opt-in and read-only, and screen access time-limited with separate local approval. Do not commit instance data. Keep `/api/v1` backward-compatible.

See [architecture](architecture.md), [design](../Design/Computer/design.md) and [API](../Docs/Code-docs/Computer/API.md).

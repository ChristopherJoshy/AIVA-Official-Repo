---
description: Run the deterministic AIVA lint engine on staged changes and fix violations
agent: build
---
Run the AIVA lint engine and inspect all findings:

1. Run `python3 scripts/aiva_lint.py --staged` (on Windows, use `python scripts/aiva_lint.py --staged` if `python3` is unavailable).
2. If any errors or warnings appear, fix every violation inside your authorized folder (respecting `/AGENTS.md` strictly) and re-run `scripts/aiva_lint.py --staged` until it exits `0`.

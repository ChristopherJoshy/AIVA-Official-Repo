---
description: Verify all AIVA gates (lint, tests, docs, design fidelity) and open a detailed PR
agent: build
---
Execute the AIVA Pre-PR Verification Gate for branch !`git rev-parse --abbrev-ref HEAD`:

1. Verify GitHub identity via `gh api user --jq .login` and confirm branch naming `<folder>-<username>` (never `main`).
2. Run `python3 scripts/aiva_lint.py --diff-base origin/main --strict` (or `python` on Windows). Fix any failures before proceeding.
3. Run the module's full local test suite and build/typecheck commands from `<module>/AGENTS.md`.
4. Verify `<module>/history.md`, `<module>/architecture.md`, and `Docs/Code-docs/<module>/` are updated and implementation matches `Design/<module>/design.md` 1:1.
5. Rebase/sync with `origin/main`, push your branch, and open a detailed PR targeting `main` via `gh pr create` with verification output.

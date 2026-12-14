---
description: Audit AGENTS.md files for bloat and convert repeated prose rules into deterministic lints
agent: plan
---
Audit all `AGENTS.md` files in this repository following Matt Pocock and Lauren Tan (`@poteto`) principles:

1. Flag any `AGENTS.md` over 150 lines, duplicated global rules, or brittle file-path lists.
2. Identify every prose rule that can be replaced with a deterministic check in `scripts/aiva_lint.py`, a type constraint, or an automated test.
3. Present a concrete pruning plan and proposed lint checks before making edits.

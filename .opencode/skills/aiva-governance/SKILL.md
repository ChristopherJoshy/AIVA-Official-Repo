---
name: aiva-governance
description: Enforces AIVA monorepo isolation, git/PR workflow, design fidelity, zero-comment/zero-useEffect rules, and lint-first engineering in OpenCode.
---
# AIVA Governance Skill

Load this skill whenever creating a new module `AGENTS.md`, preparing a PR, requesting cross-folder access, or adding new deterministic checks to `scripts/aiva_lint.py`.

## Core Workflow
1. **Identity First:** Always run `gh api user --jq .login` and `git rev-parse --abbrev-ref HEAD`. Never override `/AGENTS.md` unless verified as `christopherjoshy`.
2. **Prose-to-Lint Ratchet:** Whenever an agent or human repeats a mechanical mistake twice, add a check to `scripts/aiva_lint.py` instead of adding prose to `AGENTS.md`.
3. **Module `AGENTS.md` Budget:** Keep every `AGENTS.md` `<= 150` lines. Include only 1-line purpose, exact build/test commands, module invariants, and progressive-disclosure links to `architecture.md`, `Design/<module>/design.md`, and `Docs/Code-docs/<module>/`.
4. **Frequent Atomic Commits:** Commit small verified checkpoints on `<folder>-<username>` after running `scripts/aiva_lint.py --staged` so zero work is lost.

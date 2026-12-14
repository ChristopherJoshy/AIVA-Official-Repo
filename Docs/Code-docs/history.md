# Docs / Code-docs — History

## 2026-12-14 — Ported the Root `AGENTS.md` Guard to OpenCode V2
- **Author:** `binshid`
- **Scope:** `.opencode/plugins/`, `scripts/aiva_lint.py`
- **Summary:** Replaced the V1 `@opencode-ai/plugin` export with `Plugin.define` and V2 `ctx.tool.hook("execute.before")` / `ctx.shell.hook("create.before")` registrations, removed the Bun-only shell call so the guard runs on Windows and Linux, expanded shell mutation detection, and added `AIVA-PLUGIN-001` / `AIVA-PLUGIN-002` lint gates so a non-V2 plugin export fails CI.

## 2026-12-14 — Initialized Code-docs
- **Author:** `christopherjoshy`
- **Scope:** `Docs/Code-docs/`
- **Summary:** Created per-module documentation folders for `Mobile`, `Computer`, and `Robot codes`.

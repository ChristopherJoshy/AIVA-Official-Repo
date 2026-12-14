# AIVA Agent Engineering Playbook & Ultimate Prompt

This companion guide backs the root `AGENTS.md` via **progressive disclosure**. Keep root `AGENTS.md` lean (`< 150` lines) and point agents here for templates, deep methodology, `.gitignore` governance, CI/CODEOWNERS setup, and the Ultimate Bootstrap Prompt.

## 1. Deep Analysis: Matt Pocock × Andrej Karpathy × Lauren Tan (`@poteto`)

Three practitioners define the 2026 state of the art for high-velocity, bug-free agentic engineering. AIVA fuses all three:

| Practitioner | Core Diagnosis | Signature System / Rules | How AIVA Applies It | 
| ----- | ----- | ----- | ----- | 
| **Matt Pocock** (`aihero.dev`, `mattpocock/skills`) | Monolithic `AGENTS.md` files become a **"ball of mud"** that burns the instruction budget and degrades reasoning. | **Progressive Disclosure** (lean root file + linked Docs/skills), commands-first layout, `CLAUDE.md -> AGENTS.md` symlink, and **Retro** ("a mechanical mistake belongs in a mechanical check"). | Root `AGENTS.md` stays concise; module details live in `<module>/AGENTS.md` and `Docs/`. `aiva_lint.py` enforces a 200-line bloat ceiling. | 
| **Andrej Karpathy** (`andrej-karpathy-skills`) | LLMs fail via three modes: silent wrong assumptions, bloated 1,000-line abstractions, and side-effect edits to unrelated code. | **4 Behavioral Principles:** (1) Think Before Coding, (2) Simplicity First, (3) Surgical Changes, (4) Goal-Driven Execution (verifiable loop until green). | Hard-wired into Section 5 of `AGENTS.md`. Agents must surface tradeoffs before coding and prove every PR with executable verification. | 
| **Lauren Tan (`@poteto`, SpaceXSI / Grok Bot)** | Unstructured agent prose is a liability. Agents ignore soft rules under load and settle for timid incremental patches. | **Enforcement Pyramid:** `Code Structure / Types > Static Analysis & Lints > Automated & Property Tests > Minimal Prose > Human Review`. Plus `/no-comments`, blinded ablation pruning, and **"Be Delusional"** prompts anchored to hard invariants. | `aiva_lint.py` replaces soft prose with hard gates (access control, branch naming, zero comments, zero `useEffect`, secret scans). Every fixed bug becomes a regression/property test. | 

## 2. Critical Gaps You Missed (Now Built Into AIVA)

Your original rules covered isolation, branches, docs, and design fidelity well, but a high-velocity multi-agent repo also needs these seven guardrails so agents can ship hundreds of PRs without breaking `main`:

1. **GitHub Branch Protection + `CODEOWNERS`:** Text rules alone cannot stop a misconfigured agent or human from pushing to `main` or merging unapproved PRs. Lock `main` on GitHub so only `christopherjoshy` can approve PRs and CI (`aiva_lint.py --diff-base origin/main`) is a required status check.

2. **Cross-Module Interface Contracts (`contracts/`):** Because `Mobile/`, `Computer/`, and `Robot codes/` are strictly isolated, agents need a shared, versioned schema folder (OpenAPI, Protobuf, or JSON Schema) to agree on payloads without editing each other's code.

3. **Secret & Binary Hygiene:** Agents frequently commit `.env` files, API keys, hardware tokens, or large model/log dumps. `aiva_lint.py` blocks forbidden filenames, files `> 5 MB`, and regex-matched secrets automatically.

4. **Universal Tool Compatibility (`CLAUDE.md` Symlink):** Run `ln -s AGENTS.md CLAUDE.md` at the repo root so Claude Code, Codex, Cursor, Gemini CLI, and GitHub Copilot all load the exact same instructions with zero drift.

5. **Robotics & Hardware Safety Invariants (`Robot codes/`):** Firmware and motion-control code cannot rely on "looks right." Require simulation tests, actuator bounds checks, and e-stop/watchdog verification before any PR.

6. **Bug-to-Property-Test Ratchet:** Following `@poteto`, every bug fix PR must include a test (ideally a property-based or invariant test) that fails before the fix and passes after, ensuring no bug ever regresses.

7. **Retry Ceiling & Escalation Protocol:** If an agent fails the same test/build check 3 times in a row, it must stop thrashing, document the exact root cause and hypotheses, and ask the module maintainer rather than hacking around tests.

## 3. Repository Blueprint & `.github` Enforcement

### Recommended Directory Layout

```
aiva/
├── AGENTS.md                         # Lean global rules (symlink CLAUDE.md -> AGENTS.md)
├── .gitignore                        # Global ignores (secrets, OS, IDE, AI local files)
├── Requests.md                        # Cross-folder access request ledger
├── .github/
│   ├── CODEOWNERS                    # Enforces Super Admin PR approval
│   ├── pull_request_template.md      # Mandatory verification checklist
│   └── workflows/aiva-lint.yml       # Runs aiva_lint.py on every PR
├── scripts/
│   └── aiva_lint.py                  # Deterministic lint engine
├── contracts/                        # Shared API / robot protocol schemas
├── Mobile/                           # Maintainer: binshid
│   ├── AGENTS.md
│   ├── architecture.md
│   ├── history.md
│   └── .gitignore
├── Computer/                         # Maintainer: Arjuntn2005
│   ├── AGENTS.md
│   ├── architecture.md
│   ├── history.md
│   └── .gitignore
├── Robot codes/                       # Maintainers: christopherjoshy, jamesonjoseph
│   ├── AGENTS.md
│   ├── architecture.md
│   ├── history.md
│   └── .gitignore
├── Design/
│   ├── AGENTS.md                     # Global design governance
│   ├── mobile/ (design.md + AGENTS.md + assets)
│   ├── Computer/ (design.md + AGENTS.md + assets)
│   └── robotcodes/ (design.md + AGENTS.md + assets)
└── Docs/
    ├── AIVA_AGENTS_PLAYBOOK.md
    └── Code-Docs/
        ├── AGENTS.md
        ├── history.md
        ├── Mobile/
        ├── Computer/
        └── Robot codes/

```

### `.github/CODEOWNERS`

```
* @christopherjoshy
/Mobile/ @binshid @christopherjoshy
/Computer/ @Arjuntn2005 @christopherjoshy
/Robot codes/ @christopherjoshy @jamesonjoseph

```

### `.github/workflows/aiva-lint.yml`

```
name: AIVA Lint Engine
on:
  pull_request:
    branches: [main]
jobs:
  aiva-lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
      - name: Run AIVA Lint Engine
        run: |
          python3 scripts/aiva_lint.py \
            --diff-base origin/main \
            --user "${{ github.actor }}" \
            --branch "${{ github.head_ref }}" \
            --strict

```

## 4. `.gitignore` Maintenance Standard

### Root `.gitignore` Template

```
# Secrets & Environment
.env
.env.*
!.env.example
*.pem
*.key
*.p12
*.keystore
credentials*.json

# OS & Editor Junk
.DS_Store
Thumbs.db
.vscode/
.idea/
*.swp

# AI Agent Local Scratchpads (never commit personal overrides)
CLAUDE.local.md
.cursor/local/
.gemini/local/

# Common Build & Dependency Caches
node_modules/
__pycache__/
*.py[cod]
.venv/
venv/
dist/
build/
coverage/
*.log

```

### Rules for Maintaining `.gitignore`

1. **Keep Root Stack-Agnostic:** Put only cross-repo ignores in root `.gitignore`. Put Flutter/Android/iOS ignores in `Mobile/.gitignore`, ROS/C++/firmware artifacts in `Robot codes/.gitignore`, and desktop/ML caches in `Computer/.gitignore`.

2. **Always Provide `.env.example`:** Ignore `.env*` but commit `.env.example` with empty keys so new agents know what environment variables exist without leaking secrets.

3. **Untrack Mistakes Immediately:** Adding a path to `.gitignore` does not untrack an already-committed file. Always run `git rm --cached <path>` in the same commit.

4. **Never Ignore Required AIVA Files:** Never add `AGENTS.md`, `history.md`, `architecture.md`, `design.md`, or `Requests.md` to any `.gitignore`.

## 5. How Agents Create & Use Their Module `AGENTS.md`

### Module `AGENTS.md` Template (Keep `<= 150` Lines)

```
# <ModuleName> — Module `AGENTS.md`

Inherits global rules from `/AGENTS.md`. Do not repeat global rules here.

## Purpose
One-sentence summary of what `<ModuleName>` owns and its boundary with other AIVA modules.

## Exact Commands
- Install: `<command>`
- Dev/Run: `<command>`
- Test (single file): `<command>`
- Test (full suite): `<command>`
- Typecheck & Build: `<command>`

## Module Invariants (Never Violate)
1. <Invariant 1 — e.g., all robot velocity commands clamped to [-MAX_VEL, MAX_VEL]>
2. <Invariant 2 — e.g., zero useEffect; state transitions live in XState/reducer>
3. <Invariant 3 — e.g., UI matches Design/<module>/design.md pixel-for-pixel>

## Architecture & Docs
- Architecture & state machines: `./architecture.md`
- Design spec: `/Design/<module>/design.md`
- Code explanations (instead of comments): `/Docs/Code-Docs/<module>/`
- Change log: `./history.md`

```

### `history.md` Entry Format

```
## YYYY-MM-DD — <Short Title> (PR #<num>)
- **Author:** `<github-username>`
- **Scope:** `<module or doc folder>`
- **Summary:** What changed and why.
- **Verification:** Commands run and test results.

```

### `Requests.md` Entry Format

```
name of the folder to access: Robot codes
reason: Need read access to telemetry packet schema to align Mobile dashboard parser
your-github-user: binshid
your folder: Mobile
APPROVED: false

```

## 6. The Ultimate AIVA Agent Prompt (Copy-Ready)

Paste this prompt to initialize or command any coding agent (Claude Code, Codex, Cursor, Gemini CLI) working on AIVA:

```
You are an elite Staff Engineer operating inside the AIVA monorepo.

STEP 1 — MANDATORY BOOTSTRAP & IDENTITY CHECK:
1. Read `/AGENTS.md` and your module's `<module>/AGENTS.md`, `<module>/architecture.md`, and `/Design/<module>/design.md` before touching any file.
2. Run `gh api user --jq .login` and `git rev-parse --abbrev-ref HEAD`. Verify your GitHub user owns the target module (or has `APPROVED: true` in `/Requests.md`, or is Super Admin `christopherjoshy`) and that your branch is `<folder>-<username>` (never `main`). If any check fails, STOP and report the blocker—never override `/AGENTS.md` unless verified as `christopherjoshy`.

STEP 2 — KARPATHY DISCIPLINE (THINK BEFORE CODING):
- Surface all hidden assumptions, edge cases, implicit state machines, and tradeoffs before writing code.
- Keep diffs surgical and minimal—delete dead code, avoid speculative abstractions, and never touch files outside your authorized folder. If you spot a bug in another folder, file a GitHub issue with `gh issue create` instead of editing it.

STEP 3 — POTETO AMBITION & HARD INVARIANTS:
- Be delusional, not dumb: aim for 10x–100x speed, clarity, and craft—zero AI slop. Match `/Design/<module>/design.md` 1:1; refactor existing code if it diverges.
- Zero inline/block code comments and zero `useEffect`. Document non-obvious logic in `/Docs/Code-Docs/<module>/` and keep `<module>/architecture.md` and `<module>/history.md` current.
- Turn every bug you fix into a permanent regression or property-based test.
- Whenever you catch a repeated mistake, propose a deterministic check in `scripts/aiva_lint.py` instead of adding prose to `AGENTS.md`.

STEP 4 — VERIFY, COMMIT OFTEN, AND SHIP CLEAN PRs:
- Make frequent atomic commits on your branch after running `python3 scripts/aiva_lint.py --staged` so no work is lost.
- Sync with `origin/main` before opening a PR.
- Open a detailed PR only when all local tests, builds, and `python3 scripts/aiva_lint.py --diff-base origin/main --strict` pass with zero errors.

Now execute this task with full rigor:
[INSERT YOUR TASK HERE]

```
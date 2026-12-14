#!/usr/bin/env python3
from __future__ import annotations

import argparse
import json
import os
import re
import stat
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Set, Tuple

SUPER_ADMINS: Set[str] = {"christopherjoshy"}

FOLDER_MAINTAINERS: Dict[str, Set[str]] = {
    "mobile": {"binshid"},
    "computer": {"Arjuntn2005".lower()},
    "robot codes": {"christopherjoshy", "jamesonjoseph"},
    "robotcodes": {"christopherjoshy", "jamesonjoseph"},
}

CODE_MODULES: Tuple[str, ...] = ("Mobile", "Computer", "Robot codes")
MAX_AGENTS_MD_LINES: int = 200
MAX_FILE_SIZE_BYTES: int = 5 * 1024 * 1024
GLOBAL_AGENTS_MD_LOCK_MARKER: str = "Global `AGENTS.md` Lock"

CODE_EXTENSIONS: Set[str] = {
    ".py", ".js", ".jsx", ".ts", ".tsx", ".dart", ".kt", ".kts",
    ".swift", ".java", ".c", ".cc", ".cpp", ".h", ".hpp", ".rs", ".go",
}

SLASH_COMMENT_EXTS: Set[str] = {
    ".js", ".jsx", ".ts", ".tsx", ".dart", ".kt", ".kts",
    ".swift", ".java", ".c", ".cc", ".cpp", ".h", ".hpp", ".rs", ".go",
}

HASH_COMMENT_EXTS: Set[str] = {".py"}

FORBIDDEN_FILE_PATTERNS: Tuple[re.Pattern[str], ...] = (
    re.compile(r"(^|/)\.env(\..+)?$"),
    re.compile(r"\.(pem|key|p12|pfx|jks|keystore)$", re.IGNORECASE),
    re.compile(r"(^|/)CLAUDE\.local\.md$"),
    re.compile(r"(^|/)\.opencode/local/"),
    re.compile(r"(^|/)\.DS_Store$"),
    re.compile(r"(^|/)node_modules/"),
    re.compile(r"(^|/)__pycache__/"),
    re.compile(r"(^|/)(\.venv|venv)/"),
)

SECRET_CONTENT_PATTERNS: Tuple[Tuple[str, re.Pattern[str]], ...] = (
    ("AWS_ACCESS_KEY", re.compile(r"AKIA[0-9A-Z]{16}")),
    ("PRIVATE_KEY_HEADER", re.compile(r"-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----")),
    ("GITHUB_TOKEN", re.compile(r"gh[pousr]_[A-Za-z0-9_]{36,}")),
    ("GENERIC_API_KEY", re.compile(r'(?i)(api[_-]?key|secret[_-]?key|access[_-]?token)\s*[:=]\s*["\'][A-Za-z0-9_\-]{20,}["\']')),
)

REQUIRED_GITIGNORE_ENTRIES: Tuple[str, ...] = (
    ".env",
    ".DS_Store",
    "CLAUDE.local.md",
    "node_modules/",
    "__pycache__/",
)


@dataclass
class Finding:
    code: str
    severity: str
    path: str
    line: Optional[int]
    message: str

    def to_dict(self) -> Dict[str, object]:
        return {
            "code": self.code,
            "severity": self.severity,
            "path": self.path,
            "line": self.line,
            "message": self.message,
        }


def normalize_folder_key(name: str) -> str:
    cleaned = name.strip().strip("/").lower()
    if cleaned in {"robot codes", "robotcodes", "robot-codes", "robot_codes"}:
        return "robot codes"
    return cleaned


def run_cmd(args: Sequence[str], cwd: Path) -> Tuple[int, str, str]:
    try:
        proc = subprocess.run(
            list(args),
            cwd=str(cwd),
            capture_output=True,
            text=True,
            check=False,
        )
        return proc.returncode, proc.stdout.strip(), proc.stderr.strip()
    except FileNotFoundError as exc:
        return 127, "", str(exc)


def detect_github_user(cwd: Path, override: Optional[str]) -> Tuple[Optional[str], Optional[str]]:
    if override:
        return override.strip(), None
    rc, out, err = run_cmd(["gh", "api", "user", "--jq", ".login"], cwd)
    if rc == 0 and out:
        return out.splitlines()[0].strip(), None
    return None, err or "Unable to resolve GitHub user via `gh api user --jq .login`."


def detect_git_branch(cwd: Path, override: Optional[str]) -> Optional[str]:
    if override:
        return override.strip()
    rc, out, _ = run_cmd(["git", "rev-parse", "--abbrev-ref", "HEAD"], cwd)
    if rc == 0 and out:
        return out
    return None


def find_case_insensitive_file(directory: Path, target_name: str) -> Optional[Path]:
    if not directory.is_dir():
        return None
    target_lower = target_name.lower()
    for entry in directory.iterdir():
        if entry.is_file() and entry.name.lower() == target_lower:
            return entry
    return None


def find_case_insensitive_dir(directory: Path, target_name: str) -> Optional[Path]:
    if not directory.is_dir():
        return None
    target_lower = target_name.lower()
    for entry in directory.iterdir():
        if entry.is_dir() and entry.name.lower() == target_lower:
            return entry
    return None


def parse_requests_md(repo_root: Path) -> Dict[str, Set[str]]:
    approved: Dict[str, Set[str]] = {}
    req_file = find_case_insensitive_file(repo_root, "Requests.md") or find_case_insensitive_file(repo_root, "request.md")
    if not req_file:
        return approved

    text = req_file.read_text(encoding="utf-8", errors="replace")
    blocks = re.split(r"\n\s*\n+", text)
    for block in blocks:
        if "```" in block:
            continue
        fields: Dict[str, str] = {}
        for raw_line in block.splitlines():
            line = raw_line.strip().lstrip("-* ").strip()
            if ":" not in line:
                continue
            key, val = line.split(":", 1)
            fields[key.strip().lower()] = val.strip()
        target = normalize_folder_key(fields.get("name of the folder to access", ""))
        user = (
            fields.get("your-github-user")
            or fields.get("you-github-user")
            or ""
        ).strip().lower()
        is_approved = fields.get("approved", "").strip().lower() == "true"
        if target and user and is_approved:
            approved.setdefault(user, set()).add(target)
    return approved


def get_changed_files(repo_root: Path, mode: str, diff_base: Optional[str]) -> List[Path]:
    if mode == "staged":
        rc, out, _ = run_cmd(["git", "diff", "--cached", "--name-only", "--diff-filter=ACMR"], repo_root)
        if rc == 0:
            return [repo_root / p for p in out.splitlines() if p.strip()]
        return []
    if mode == "diff" and diff_base:
        rc, out, _ = run_cmd(["git", "diff", "--name-only", "--diff-filter=ACMR", f"{diff_base}...HEAD"], repo_root)
        if rc != 0:
            rc, out, _ = run_cmd(["git", "diff", "--name-only", "--diff-filter=ACMR", diff_base], repo_root)
        if rc == 0:
            return [repo_root / p for p in out.splitlines() if p.strip()]
        return []

    files: List[Path] = []
    skip_dirs = {".git", "node_modules", "__pycache__", ".venv", "venv", "dist", "build"}
    for root, dirs, filenames in os.walk(repo_root):
        dirs[:] = [d for d in dirs if d not in skip_dirs]
        for fname in filenames:
            files.append(Path(root) / fname)
    return files


def check_branch_rules(branch: Optional[str], user: Optional[str], findings: List[Finding]) -> None:
    if not branch or branch == "HEAD":
        return
    if branch in {"main", "master"}:
        findings.append(
            Finding(
                code="AIVA-GIT-001",
                severity="ERROR",
                path=".git/HEAD",
                line=None,
                message=f"Direct commits/pushes on '{branch}' are forbidden. Use '<folder>-<username>' and open a PR.",
            )
        )
        return

    if not user:
        return
    user_lower = user.lower()
    if user_lower in SUPER_ADMINS:
        return

    valid_branches: Set[str] = set()
    for folder, owners in FOLDER_MAINTAINERS.items():
        if user_lower in owners:
            slug = folder.replace(" ", "")
            dashed = folder.replace(" ", "-")
            valid_branches.add(f"{slug}-{user_lower}")
            valid_branches.add(f"{dashed}-{user_lower}")

    if valid_branches and branch.lower() not in valid_branches:
        expected = ", ".join(sorted(valid_branches))
        findings.append(
            Finding(
                code="AIVA-GIT-002",
                severity="ERROR",
                path=".git/HEAD",
                line=None,
                message=f"Branch '{branch}' violates naming rule. Expected one of: {expected}.",
            )
        )


def check_folder_permissions(
    repo_root: Path,
    changed_files: Sequence[Path],
    user: Optional[str],
    approved_grants: Dict[str, Set[str]],
    findings: List[Finding],
) -> None:
    if not user:
        findings.append(
            Finding(
                code="AIVA-AUTH-001",
                severity="ERROR",
                path=".",
                line=None,
                message="Could not verify GitHub identity via `gh api user --jq .login`. Authenticate `gh` or pass --user.",
            )
        )
        return

    user_lower = user.lower()
    if user_lower in SUPER_ADMINS:
        return

    user_grants = approved_grants.get(user_lower, set())

    for file_path in changed_files:
        try:
            rel = file_path.relative_to(repo_root)
        except ValueError:
            continue
        parts = rel.parts
        if not parts:
            continue

        top_key = normalize_folder_key(parts[0])
        if top_key in FOLDER_MAINTAINERS:
            owners = FOLDER_MAINTAINERS[top_key]
            if user_lower not in owners and top_key not in user_grants:
                findings.append(
                    Finding(
                        code="AIVA-ACCESS-001",
                        severity="ERROR",
                        path=rel.as_posix(),
                        line=None,
                        message=(
                            f"User '{user}' lacks permission to modify '{parts[0]}/'. "
                            "Submit a request in root Requests.md and wait for maintainer APPROVED: true."
                        ),
                    )
                )
        elif top_key == "design" and len(parts) >= 2:
            sub_key = normalize_folder_key(parts[1])
            if sub_key in FOLDER_MAINTAINERS:
                owners = FOLDER_MAINTAINERS[sub_key]
                if user_lower not in owners and sub_key not in user_grants:
                    findings.append(
                        Finding(
                            code="AIVA-ACCESS-002",
                            severity="ERROR",
                            path=rel.as_posix(),
                            line=None,
                            message=f"User '{user}' cannot modify Design/{parts[1]}/ without maintainer approval.",
                        )
                    )


def get_changed_paths(repo_root: Path, mode: str, diff_base: Optional[str]) -> List[str]:
    if mode == "staged":
        args = ["git", "diff", "--cached", "--name-only", "--diff-filter=ACMRD"]
    elif mode == "diff" and diff_base:
        args = ["git", "diff", "--name-only", "--diff-filter=ACMRD", f"{diff_base}...HEAD"]
    else:
        return []
    rc, out, _ = run_cmd(args, repo_root)
    if rc != 0 and mode == "diff" and diff_base:
        rc, out, _ = run_cmd(["git", "diff", "--name-only", "--diff-filter=ACMRD", diff_base], repo_root)
    if rc != 0:
        return []
    return [line.strip().lower() for line in out.splitlines() if line.strip()]


def read_file_at_ref(repo_root: Path, ref: str, rel_path: str) -> Optional[str]:
    rc, out, _ = run_cmd(["git", "show", f"{ref}:{rel_path}"], repo_root)
    if rc == 0:
        return out
    return None


def check_global_agents_md_lock(
    repo_root: Path,
    mode: str,
    diff_base: Optional[str],
    user: Optional[str],
    findings: List[Finding],
) -> None:
    if not user or user.lower() in SUPER_ADMINS:
        return
    if "agents.md" not in get_changed_paths(repo_root, mode, diff_base):
        return
    base_ref = "HEAD" if mode == "staged" else (diff_base or "origin/main")
    base_text = read_file_at_ref(repo_root, base_ref, "AGENTS.md")
    if base_text is None or GLOBAL_AGENTS_MD_LOCK_MARKER not in base_text:
        return
    admin = sorted(SUPER_ADMINS)[0]
    findings.append(
        Finding(
            code="AIVA-ACCESS-003",
            severity="ERROR",
            path="AGENTS.md",
            line=None,
            message=(
                f"Root AGENTS.md is locked: only Super Admin '{admin}' may modify it. "
                f"Change by '{user}' is force-rejected."
            ),
        )
    )


def strip_strings_preserve_len(line: str) -> str:
    result: List[str] = []
    in_quote: Optional[str] = None
    escaped = False
    for ch in line:
        if escaped:
            result.append(" ")
            escaped = False
            continue
        if in_quote:
            if ch == "\\":
                escaped = True
                result.append(" ")
            elif ch == in_quote:
                in_quote = None
                result.append(ch)
            else:
                result.append(" ")
        else:
            if ch in {"'", '"', "`"}:
                in_quote = ch
                result.append(ch)
            else:
                result.append(ch)
    return "".join(result)


def check_source_code_rules(repo_root: Path, files: Sequence[Path], findings: List[Finding]) -> None:
    use_effect_re = re.compile(r"\b(?:React\.)?useEffect\s*\(")

    for file_path in files:
        if not file_path.is_file():
            continue
        try:
            rel_str = file_path.relative_to(repo_root).as_posix()
        except ValueError:
            rel_str = str(file_path)

        if file_path.name in {"aiva_lint.py", "setup_aiva.py"}:
            continue

        ext = file_path.suffix.lower()
        if ext not in CODE_EXTENSIONS:
            continue

        text = file_path.read_text(encoding="utf-8", errors="replace")
        lines = text.splitlines()

        in_block_comment = False
        for idx, raw_line in enumerate(lines, start=1):
            if use_effect_re.search(raw_line):
                findings.append(
                    Finding(
                        code="AIVA-CODE-002",
                        severity="ERROR",
                        path=rel_str,
                        line=idx,
                        message="Forbidden `useEffect` detected. Use derived state, event handlers, or explicit state machines.",
                    )
                )

            masked = strip_strings_preserve_len(raw_line)

            if ext in HASH_COMMENT_EXTS:
                if idx == 1 and raw_line.startswith("#!"):
                    continue
                if "#" in masked:
                    findings.append(
                        Finding(
                            code="AIVA-CODE-001",
                            severity="ERROR",
                            path=rel_str,
                            line=idx,
                            message="Inline comment forbidden. Move explanations to Docs/Code-docs/<module>/.",
                        )
                    )
            elif ext in SLASH_COMMENT_EXTS:
                if in_block_comment:
                    if "*/" in masked:
                        in_block_comment = False
                    continue
                if "//" in masked or "/*" in masked:
                    findings.append(
                        Finding(
                            code="AIVA-CODE-001",
                            severity="ERROR",
                            path=rel_str,
                            line=idx,
                            message="Code comment forbidden. Move explanations to Docs/Code-docs/<module>/.",
                        )
                    )
                    if "/*" in masked and "*/" not in masked:
                        in_block_comment = True


def check_opencode_plugin_contract(repo_root: Path, findings: List[Finding]) -> None:
    plugins_root = find_case_insensitive_dir(repo_root, ".opencode")
    plugins_dir = find_case_insensitive_dir(plugins_root, "plugins") if plugins_root else None
    if not plugins_dir:
        return
    define_re = re.compile(r"export\s+default\s+Plugin\.define\s*\(")
    id_re = re.compile(r"\bid\s*:\s*['\"][^'\"]+['\"]")
    for entry in sorted(plugins_dir.glob("*.ts")):
        text = entry.read_text(encoding="utf-8", errors="replace")
        rel = entry.relative_to(repo_root).as_posix()
        legacy = text.find("@opencode-ai/plugin")
        if legacy >= 0:
            findings.append(
                Finding(
                    code="AIVA-PLUGIN-001",
                    severity="ERROR",
                    path=rel,
                    line=text[:legacy].count("\n") + 1,
                    message="V1 plugin package `@opencode-ai/plugin` cannot load in OpenCode V2. Import `@opencode/plugin`.",
                )
            )
        if not define_re.search(text) or not id_re.search(text):
            findings.append(
                Finding(
                    code="AIVA-PLUGIN-002",
                    severity="ERROR",
                    path=rel,
                    line=None,
                    message="OpenCode V2 plugins must default-export `Plugin.define({ id, setup })`.",
                )
            )


def check_structure_and_docs(repo_root: Path, findings: List[Finding]) -> None:
    if not find_case_insensitive_file(repo_root, "AGENTS.md"):
        findings.append(
            Finding(
                code="AIVA-STRUCT-001",
                severity="ERROR",
                path="AGENTS.md",
                line=None,
                message="Missing root AGENTS.md.",
            )
        )

    docs_dir = find_case_insensitive_dir(repo_root, "Docs")
    code_docs_root = find_case_insensitive_dir(docs_dir, "Code-docs") if docs_dir else None

    for module in CODE_MODULES:
        mod_dir = find_case_insensitive_dir(repo_root, module)
        if not mod_dir and module == "Robot codes":
            mod_dir = find_case_insensitive_dir(repo_root, "Robotcodes")
        if not mod_dir:
            continue

        for required_file in ("AGENTS.md", "history.md", "architecture.md"):
            if not find_case_insensitive_file(mod_dir, required_file):
                findings.append(
                    Finding(
                        code="AIVA-STRUCT-002",
                        severity="ERROR",
                        path=f"{mod_dir.name}/{required_file}",
                        line=None,
                        message=f"Module '{mod_dir.name}' is missing required '{required_file}'.",
                    )
                )

        if code_docs_root:
            if not find_case_insensitive_dir(code_docs_root, mod_dir.name):
                findings.append(
                    Finding(
                        code="AIVA-STRUCT-005",
                        severity="WARNING",
                        path=f"{docs_dir.name}/{code_docs_root.name}/{mod_dir.name}",
                        line=None,
                        message=f"Missing Docs/Code-docs/{mod_dir.name}/ folder for code documentation.",
                    )
                )

    design_dir = find_case_insensitive_dir(repo_root, "Design")
    if design_dir:
        if not find_case_insensitive_file(design_dir, "AGENTS.md"):
            findings.append(
                Finding(
                    code="AIVA-STRUCT-003",
                    severity="ERROR",
                    path=f"{design_dir.name}/AGENTS.md",
                    line=None,
                    message="Global Design/AGENTS.md is required.",
                )
            )
        for child in sorted(design_dir.iterdir()):
            if child.is_dir() and not child.name.startswith("."):
                for req in ("design.md", "AGENTS.md"):
                    if not find_case_insensitive_file(child, req):
                        findings.append(
                            Finding(
                                code="AIVA-STRUCT-003",
                                severity="ERROR",
                                path=f"{design_dir.name}/{child.name}/{req}",
                                line=None,
                                message=f"Design folder '{child.name}' is missing required '{req}'.",
                            )
                        )

    if docs_dir:
        for child in sorted(docs_dir.iterdir()):
            if child.is_dir() and not child.name.startswith("."):
                for req in ("AGENTS.md", "history.md"):
                    if not find_case_insensitive_file(child, req):
                        findings.append(
                            Finding(
                                code="AIVA-STRUCT-004",
                                severity="ERROR",
                                path=f"{docs_dir.name}/{child.name}/{req}",
                                line=None,
                                message=f"Docs subfolder '{child.name}' is missing required '{req}'.",
                            )
                        )


def check_agents_md_bloat(repo_root: Path, findings: List[Finding]) -> None:
    skip_dirs = {".git", "node_modules", "__pycache__", ".venv", "venv"}
    for root, dirs, filenames in os.walk(repo_root):
        dirs[:] = [d for d in dirs if d not in skip_dirs]
        for fname in filenames:
            if fname.lower() == "agents.md":
                fpath = Path(root) / fname
                line_count = len(fpath.read_text(encoding="utf-8", errors="replace").splitlines())
                if line_count > MAX_AGENTS_MD_LINES:
                    rel = fpath.relative_to(repo_root).as_posix()
                    findings.append(
                        Finding(
                            code="AIVA-BLOAT-001",
                            severity="WARNING",
                            path=rel,
                            line=line_count,
                            message=(
                                f"{rel} has {line_count} lines (budget: <= {MAX_AGENTS_MD_LINES}). "
                                "Move detail to linked docs or deterministic lints."
                            ),
                        )
                    )


def check_gitignore_and_secrets(repo_root: Path, files: Sequence[Path], findings: List[Finding]) -> None:
    gitignore = repo_root / ".gitignore"
    if not gitignore.is_file():
        findings.append(
            Finding(
                code="AIVA-IGNORE-001",
                severity="ERROR",
                path=".gitignore",
                line=None,
                message="Missing root .gitignore file.",
            )
        )
    else:
        entries = {
            line.strip()
            for line in gitignore.read_text(encoding="utf-8", errors="replace").splitlines()
            if line.strip() and not line.strip().startswith("#")
        }
        for req in REQUIRED_GITIGNORE_ENTRIES:
            if req not in entries and req.rstrip("/") not in entries:
                findings.append(
                    Finding(
                        code="AIVA-IGNORE-002",
                        severity="WARNING",
                        path=".gitignore",
                        line=None,
                        message=f"Root .gitignore should include '{req}'.",
                    )
                )

    for file_path in files:
        if not file_path.is_file():
            continue
        try:
            rel_str = file_path.relative_to(repo_root).as_posix()
        except ValueError:
            continue

        for pat in FORBIDDEN_FILE_PATTERNS:
            if pat.search(rel_str):
                findings.append(
                    Finding(
                        code="AIVA-IGNORE-003",
                        severity="ERROR",
                        path=rel_str,
                        line=None,
                        message="Tracked/staged file matches forbidden secret, cache, or local-only pattern.",
                    )
                )
                break

        if file_path.stat().st_size > MAX_FILE_SIZE_BYTES:
            findings.append(
                Finding(
                    code="AIVA-SIZE-001",
                    severity="ERROR",
                    path=rel_str,
                    line=None,
                    message=f"File exceeds 5 MB limit ({file_path.stat().st_size} bytes). Use Git LFS or external storage.",
                )
            )

        if file_path.suffix.lower() in CODE_EXTENSIONS or file_path.suffix.lower() in {".json", ".yaml", ".yml", ".toml"}:
            if file_path.name in {"aiva_lint.py", "setup_aiva.py"}:
                continue
            content = file_path.read_text(encoding="utf-8", errors="replace")
            for secret_name, secret_re in SECRET_CONTENT_PATTERNS:
                match = secret_re.search(content)
                if match:
                    line_no = content[: match.start()].count("\n") + 1
                    findings.append(
                        Finding(
                            code="AIVA-SEC-001",
                            severity="ERROR",
                            path=rel_str,
                            line=line_no,
                            message=f"Potential hardcoded secret ({secret_name}) detected.",
                        )
                    )


def install_git_hooks(repo_root: Path) -> int:
    hooks_dir = repo_root / ".git" / "hooks"
    if not hooks_dir.is_dir():
        print("Error: .git/hooks directory not found. Run from inside a git repository.", file=sys.stderr)
        return 1

    hook_runner = (
        "#!/bin/sh\n"
        "set -e\n"
        "if command -v python3 >/dev/null 2>&1 && python3 --version >/dev/null 2>&1; then\n"
        "  PY=python3\n"
        "elif command -v python >/dev/null 2>&1 && python --version >/dev/null 2>&1; then\n"
        "  PY=python\n"
        "else\n"
        "  echo \"Python 3 is required for AIVA lint hooks.\" >&2; exit 1\n"
        "fi\n"
    )

    pre_commit = hooks_dir / "pre-commit"
    pre_commit.write_text(hook_runner + 'exec "$PY" scripts/aiva_lint.py --staged\n', encoding="utf-8", newline="\n")
    pre_commit.chmod(pre_commit.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)

    pre_push = hooks_dir / "pre-push"
    pre_push.write_text(hook_runner + 'exec "$PY" scripts/aiva_lint.py --diff-base origin/main\n', encoding="utf-8", newline="\n")
    pre_push.chmod(pre_push.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)

    print(f"Installed cross-platform AIVA git hooks in {hooks_dir}")
    return 0


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="AIVA Deterministic Monorepo Lint Engine")
    parser.add_argument("--repo", default=".", help="Path to repository root (default: .)")
    parser.add_argument("--staged", action="store_true", help="Lint only git staged files")
    parser.add_argument("--diff-base", default=None, help="Lint files changed since git ref (e.g. main)")
    parser.add_argument("--all", action="store_true", help="Lint entire repository")
    parser.add_argument("--structure-only", action="store_true", help="Verify repo structure, bloat, and .gitignore only")
    parser.add_argument("--user", default=None, help="Override GitHub username (default: `gh api user`)")
    parser.add_argument("--branch", default=None, help="Override git branch name")
    parser.add_argument("--json", action="store_true", help="Emit findings as JSON")
    parser.add_argument("--strict", action="store_true", help="Treat warnings as errors")
    parser.add_argument("--init-hooks", action="store_true", help="Install pre-commit and pre-push git hooks")
    args = parser.parse_args(argv)

    repo_root = Path(args.repo).resolve()
    if args.init_hooks:
        return install_git_hooks(repo_root)

    mode = "structure" if args.structure_only else ("staged" if args.staged else ("diff" if args.diff_base else "all"))
    findings: List[Finding] = []
    user: Optional[str] = None
    branch: Optional[str] = None

    if args.structure_only:
        check_structure_and_docs(repo_root, findings)
        check_agents_md_bloat(repo_root, findings)
        check_gitignore_and_secrets(repo_root, [], findings)
        check_opencode_plugin_contract(repo_root, findings)
    else:
        user, _ = detect_github_user(repo_root, args.user)
        branch = detect_git_branch(repo_root, args.branch)
        approved_grants = parse_requests_md(repo_root)
        files = get_changed_files(repo_root, mode, args.diff_base)
        check_branch_rules(branch, user, findings)
        check_folder_permissions(repo_root, files, user, approved_grants, findings)
        check_global_agents_md_lock(repo_root, mode, args.diff_base, user, findings)
        check_source_code_rules(repo_root, files, findings)
        check_structure_and_docs(repo_root, findings)
        check_agents_md_bloat(repo_root, findings)
        check_gitignore_and_secrets(repo_root, files, findings)
        check_opencode_plugin_contract(repo_root, findings)

    errors = [f for f in findings if f.severity == "ERROR"]
    warnings = [f for f in findings if f.severity == "WARNING"]

    if args.json:
        print(
            json.dumps(
                {
                    "user": user,
                    "branch": branch,
                    "mode": mode,
                    "errors": len(errors),
                    "warnings": len(warnings),
                    "findings": [f.to_dict() for f in findings],
                },
                indent=2,
            )
        )
    else:
        print(f"AIVA Lint Engine | user={user or 'N/A'} | branch={branch or 'N/A'} | mode={mode}")
        for f in findings:
            loc = f"{f.path}:{f.line}" if f.line is not None else f.path
            print(f"[{f.severity}] {f.code} {loc} — {f.message}")
        print(f"Summary: {len(errors)} error(s), {len(warnings)} warning(s).")

    if errors or (args.strict and warnings):
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

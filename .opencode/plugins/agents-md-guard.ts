import type { Plugin } from "@opencode-ai/plugin"
import { existsSync } from "node:fs"
import path from "node:path"

const SUPER_ADMIN = "christopherjoshy"
const WRITE_TOOLS = new Set(["write", "edit", "patch", "multiedit", "apply_patch"])
const MENTION = /agents\.md/i
const MUTATION_PATTERNS: RegExp[] = [
  />{1,2}\s*["']?[^|;&\s]*agents\.md/i,
  /\btee\b[^|;&]*agents\.md/i,
  /\b(set-content|out-file|add-content|new-item|copy-item|move-item)\b[^|;&]*agents\.md/i,
  /\b(cp|mv|copy|move)\b[^|;&]*\s["']?[^|;&]*agents\.md["']?\s*$/i,
  /\bsed\s+-i[^|;&]*agents\.md/i,
  /\bperl\s+-pi[^|;&]*agents\.md/i,
  /\btruncate\b[^|;&]*agents\.md/i,
  /\bdd\b[^|;&]*of=["']?[^|;&\s]*agents\.md/i,
]
const PATCH_TARGET = /(^|\n)\s*(?:\+\+\+ b\/|\*\*\* (?:Add|Update) File:\s*)agents\.md\b/i

function repoRootFrom(start: string) {
  let current = path.resolve(start)
  while (true) {
    if (existsSync(path.join(current, ".git"))) return current
    const parent = path.dirname(current)
    if (parent === current) return path.resolve(start)
    current = parent
  }
}

function normalize(value: string) {
  return value.replace(/\\/g, "/").toLowerCase()
}

export const AgentsMdGuard: Plugin = async ({ $, directory }) => {
  const root = repoRootFrom(directory)
  let cached: Promise<string | null> | null = null

  const currentUser = () => {
    if (!cached) {
      cached = (async () => {
        try {
          const out = await $`gh api user --jq .login`.text()
          const login = out.trim().toLowerCase()
          return login || null
        } catch {
          return null
        }
      })()
    }
    return cached
  }

  const reject = async (target: string) => {
    const login = await currentUser()
    if (login === SUPER_ADMIN) return
    throw new Error(
      `AIVA Global AGENTS.md Lock: only Super Admin '${SUPER_ADMIN}' may modify the root AGENTS.md. ` +
        `Rejected ${target} for '${login ?? "unverified"}'. See AGENTS.md section 2.`,
    )
  }

  const isLockedTarget = (candidate: unknown) => {
    if (typeof candidate !== "string" || !candidate) return false
    const resolved = path.resolve(root, candidate)
    return normalize(path.relative(root, resolved)) === "agents.md"
  }

  return {
    "tool.execute.before": async (input, output) => {
      const args = (output.args ?? {}) as Record<string, unknown>

      if (WRITE_TOOLS.has(input.tool)) {
        const candidate = args.filePath ?? args.path ?? args.file_path
        if (isLockedTarget(candidate)) {
          await reject(String(candidate))
        }
        const body = [args.patchText, args.patch, args.content, args.newString]
          .filter((value): value is string => typeof value === "string")
          .join("\n")
        if (body && PATCH_TARGET.test(body)) {
          await reject("AGENTS.md patch")
        }
      }

      if (input.tool === "bash" || input.tool === "shell") {
        const command = typeof args.command === "string" ? args.command : ""
        if (command && MENTION.test(command) && MUTATION_PATTERNS.some((pattern) => pattern.test(command))) {
          await reject("bash write")
        }
      }
    },
  }
}

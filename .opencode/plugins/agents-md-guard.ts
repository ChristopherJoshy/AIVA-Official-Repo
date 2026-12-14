import { Plugin } from "@opencode/plugin"
import { execFile } from "node:child_process"
import { existsSync } from "node:fs"
import path from "node:path"

const SUPER_ADMIN = "christopherjoshy"
const WRITE_TOOLS = ["write", "edit", "patch", "multiedit", "apply_patch"]
const PATCH_TOOLS = ["patch", "apply_patch"]
const PATH_KEYS = ["filePath", "file_path", "path", "target_file"]
const BODY_KEYS = ["patchText", "patch", "content", "newString"]
const MENTION = /agents\.md/i
const MUTATION_PATTERNS: RegExp[] = [
  />{1,2}\s*["']?[^\s|;&"']*agents\.md/i,
  /\btee\b[^|;&\n]*agents\.md/i,
  /\b(set-content|out-file|add-content|clear-content|new-item|remove-item|copy-item|move-item|rename-item)\b[^|;&\n]*agents\.md/i,
  /\b(cp|mv|rm|copy|move|del|erase|ren|rename)\b[^|;&\n]*agents\.md/i,
  /\bsed\b[^|;&\n]*\s-i[^|;&\n]*agents\.md/i,
  /\bperl\b[^|;&\n]*\s-pi[^|;&\n]*agents\.md/i,
  /\btruncate\b[^|;&\n]*agents\.md/i,
  /\bdd\b[^|;&\n]*of=["']?[^|;&\s"']*agents\.md/i,
  /\bgit\b[^|;&\n]*\b(apply|checkout|restore|rm|mv|clean)\b[^|;&\n]*agents\.md/i,
  /\b(python|node|bun|deno)[0-9.]*\b[^|;&\n]*(write|append|rename|unlink|open)[^|;&\n]*agents\.md/i,
  /\b(python|node|bun|deno)[0-9.]*\b[^|;&\n]*agents\.md[^|;&\n]*(write|append|rename|unlink|open)/i,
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

function asRecord(value: unknown) {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {}
}

function firstString(record: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === "string" && value) return value
  }
  return undefined
}

function isWriteTool(tool: string) {
  const name = tool.toLowerCase()
  return WRITE_TOOLS.some(
    (candidate) => name === candidate || name.endsWith(`_${candidate}`) || name.endsWith(`.${candidate}`),
  )
}

function isPatchTool(tool: string) {
  const name = tool.toLowerCase()
  return PATCH_TOOLS.some(
    (candidate) => name === candidate || name.endsWith(`_${candidate}`) || name.endsWith(`.${candidate}`),
  )
}

function isLockedPath(root: string, candidate: string | undefined) {
  if (!candidate) return false
  const resolved = path.resolve(root, candidate)
  return normalize(path.relative(root, resolved)) === "agents.md"
}

function isLockedMutation(command: string) {
  return MENTION.test(command) && MUTATION_PATTERNS.some((pattern) => pattern.test(command))
}

function resolveLogin() {
  return new Promise<string | null>((resolve) => {
    execFile(
      "gh",
      ["api", "user", "--jq", ".login"],
      { timeout: 5000, windowsHide: true },
      (error, stdout) => {
        if (error) {
          resolve(null)
          return
        }
        const login = String(stdout).trim().toLowerCase()
        resolve(login || null)
      },
    )
  })
}

export default Plugin.define({
  id: "aiva.agents-md-guard",
  async setup(ctx) {
    const root = repoRootFrom(ctx.location.project.canonical || ctx.location.directory)
    let cached: Promise<string | null> | null = null

    const currentUser = () => {
      cached ??= resolveLogin()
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

    await ctx.tool.hook("execute.before", async (event) => {
      if (!isWriteTool(event.tool)) return
      const args = asRecord(event.input)
      const candidate = firstString(args, PATH_KEYS)
      if (isLockedPath(root, candidate)) {
        await reject(String(candidate))
        return
      }
      if (candidate && !isPatchTool(event.tool)) return
      const body = BODY_KEYS.map((key) => args[key])
        .filter((value): value is string => typeof value === "string")
        .join("\n")
      if (body && PATCH_TARGET.test(body)) await reject(`${event.tool} write`)
    })

    await ctx.shell.hook("create.before", async (event) => {
      const command = typeof event.command === "string" ? event.command : ""
      if (command && isLockedMutation(command)) await reject(`shell write in ${event.cwd}`)
    })
  },
})

/**
 * OpenCode server plugin for the Galaxy agentic plugins.
 *
 * The root package.json doubles as the OpenCode manifest (exports "." -> this
 * file), the same way it doubles as the Pi package manifest. OpenCode loads
 * this server part via the `plugins` config or
 * `opencode plugin add github:galaxyproject/agentic-plugins`.
 *
 * What it registers:
 *   * the `galaxy` MCP server (`uvx galaxy-mcp`), unless the user already
 *     configured a server with that name
 *   * every vendored skill, read from the plugins/<pack>/skills mirrors
 *
 * Options (plugins entry object form):
 *   { "package": "github:galaxyproject/agentic-plugins",
 *     "options": {
 *       "packs": ["galaxy-mcp", "galaxy-skills"],  // analyst pair is the default;
 *                                                  // "all" adds dev skills + Workflow Foundry casts
 *       "mcp": true,                               // false = skills only
 *       "url": "https://usegalaxy.eu"              // optional GALAXY_URL pin
 *     } }
 *
 * Credentials: GALAXY_URL and GALAXY_API_KEY are read from the environment
 * (the MCP server inherits OpenCode's process environment). Never write the
 * API key into opencode.json.
 */
import { Plugin, Skill } from "@opencode/plugin"
import { execFileSync } from "node:child_process"
import { readdirSync, readFileSync } from "node:fs"
import { basename, dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const ALL_PACKS = ["galaxy-mcp", "galaxy-skills", "galaxy-dev-skills", "foundry-skills"]
const DEFAULT_PACKS = ["galaxy-mcp", "galaxy-skills"]

interface GalaxyOptions {
  /** Pack names, or "all" for every pack including the Workflow Foundry casts. */
  packs?: string[] | "all"
  mcp?: boolean
  url?: string
}

/**
 * Pack selection when options cannot be passed: local-path plugin entries
 * only load in the plain string form (no options object), so a local
 * checkout can use GALAXY_OPENCODE_PACKS ("all" or a comma-separated list)
 * instead. Has no effect when options.packs is set.
 */
function packsFromEnv(): string[] | undefined {
  const raw = process.env.GALAXY_OPENCODE_PACKS?.trim()
  if (!raw) return undefined
  if (raw.toLowerCase() === "all") return [...ALL_PACKS]
  return raw.split(",").map((s) => s.trim()).filter(Boolean)
}

/** Repository root: this file lives in <root>/opencode/. */
const ROOT = fileURLToPath(new URL("..", import.meta.url))

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/

interface SkillDoc {
  name?: string
  description?: string
  hidden?: boolean
  body: string
}

function parseSkill(raw: string): SkillDoc | undefined {
  const m = FRONTMATTER.exec(raw)
  if (!m) return undefined
  const fm = m[1]
  const field = (key: string) => {
    const f = new RegExp(`^${key}:\\s*(.+?)\\s*$`, "m").exec(fm)
    return f ? f[1].replace(/^["']|["']$/g, "") : undefined
  }
  const hidden =
    /^disable-model-invocation:\s*true/m.test(fm) || /^\s*opencode\/autoinvoke:\s*false/m.test(fm)
  return {
    name: field("name"),
    description: field("description"),
    hidden,
    body: raw.slice(m[0].length),
  }
}

/** Every SKILL.md under `dir`, sorted, hidden entries skipped. */
function* skillFiles(dir: string): Generator<string> {
  let entries: ReturnType<typeof readdirSync>
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return
  }
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  for (const entry of entries) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue
    const path = join(dir, entry.name)
    if (entry.isDirectory()) yield* skillFiles(path)
    else if (entry.name === "SKILL.md") yield path
  }
}

function uvxOnPath(): boolean {
  try {
    execFileSync("which", ["uvx"], { stdio: "ignore" })
    return true
  } catch {
    return false
  }
}

export default Plugin.define({
  id: "galaxy",
  async setup(ctx) {
    const options = (ctx.options ?? {}) as GalaxyOptions
    const requested =
      options.packs === "all"
        ? [...ALL_PACKS]
        : Array.isArray(options.packs)
          ? options.packs
          : (packsFromEnv() ?? DEFAULT_PACKS)
    const unknown = requested.filter((p) => !ALL_PACKS.includes(p))
    if (unknown.length > 0) {
      console.warn(`[galaxy] ignoring unknown packs: ${unknown.join(", ")} (valid: ${ALL_PACKS.join(", ")})`)
    }
    const packs = requested.filter((p) => ALL_PACKS.includes(p))

    // Skills: every SKILL.md under the selected packs' mirrors. The skill ID is
    // the immediate directory name, matching OpenCode's own path-derived IDs.
    let registered = 0
    let duplicates = 0
    const seen = new Set<string>()
    await ctx.skill.transform((editor) => {
      for (const pack of packs) {
        for (const file of skillFiles(join(ROOT, "plugins", pack, "skills"))) {
          const doc = parseSkill(readFileSync(file, "utf8"))
          if (!doc) {
            console.warn(`[galaxy] ${file}: no frontmatter, skipped`)
            continue
          }
          const id = basename(dirname(file))
          if (seen.has(id)) {
            duplicates += 1
            continue
          }
          seen.add(id)
          editor.add({
            id: Skill.ID.make(id),
            name: Skill.Name.make(doc.name ?? id),
            description: doc.description ?? "Galaxy skill",
            path: Skill.Info.fields.path.make(file),
            content: doc.body,
            ...(doc.hidden ? { autoinvoke: false } : {}),
          })
          registered += 1
        }
      }
    })
    console.log(
      `[galaxy] registered ${registered} skill(s) from ${packs.join(", ")}` +
        (duplicates > 0 ? ` (${duplicates} duplicate ID(s) skipped)` : ""),
    )

    // MCP server: register `galaxy` unless the user configured that name
    // themselves; a user override always wins.
    if (options.mcp !== false) {
      if (!uvxOnPath()) {
        console.warn(
          "[galaxy] 'uvx' not found on PATH; install uv (https://docs.astral.sh/uv/) " +
            "so the galaxy-mcp server can start",
        )
      }
      await ctx.mcp.transform((editor) => {
        if (editor.get("galaxy")) return
        const environment: Record<string, string> = {}
        const url = options.url ?? process.env.GALAXY_URL
        if (url) environment.GALAXY_URL = url
        if (process.env.GALAXY_API_KEY) environment.GALAXY_API_KEY = process.env.GALAXY_API_KEY
        editor.set("galaxy", {
          type: "local",
          command: ["uvx", "galaxy-mcp"],
          ...(Object.keys(environment).length > 0 ? { environment } : {}),
        })
      })
      console.log("[galaxy] registered 'galaxy' MCP server (uvx galaxy-mcp)")
    }
  },
})

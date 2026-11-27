# Galaxy for OpenCode

Connects [OpenCode](https://opencode.ai) to Galaxy with the `galaxy-mcp` server
(48 Galaxy tools) and the curated Galaxy skill packs — including the
[Workflow Foundry](https://github.com/galaxyproject/foundry) casts for workflow
development and Nextflow → Galaxy porting.

One package carries everything: the root `package.json` of this repository is
also an OpenCode plugin manifest, the same way it doubles as the Pi package.

## Step A · Get your Galaxy API key and export credentials

1. **API key:** Log in to [usegalaxy.org](https://usegalaxy.org) (or
   [usegalaxy.eu](https://usegalaxy.eu), [usegalaxy.org.au](https://usegalaxy.org.au),
   or your institution's server) → **User › Preferences › Manage API Key** →
   **Create a new key** → copy it.
2. **User-Defined Tools beta (UseGalaxy.org):** optional; see
   [docs/galaxy-api-key.md](galaxy-api-key.md).
3. **Export credentials:** the MCP server inherits OpenCode's shell
   environment. Add both to `~/.zshrc` or `~/.bashrc` (then open a new
   terminal), or place them in a project `.env` file (gitignored):

   ```bash
   export GALAXY_URL="https://usegalaxy.org"   # no /api suffix
   export GALAXY_API_KEY="paste-your-key-here"
   ```

   Never put the API key in `opencode.json` itself.

## Step B · Install

**Needs:** OpenCode CLI (`opencode --version`) and
[uv](https://docs.astral.sh/uv/) on your `PATH` (`uv --version`).

```bash
opencode plugin add github:galaxyproject/agentic-plugins
```

This installs the plugin globally and registers the default **analyst pair**
(`galaxy-mcp` server + `galaxy-skills`). Reload or restart OpenCode sessions to
pick it up.

### Workflow development and Nextflow → Galaxy porting

Add the developer packs in `~/.config/opencode/opencode.jsonc` (or the
project's `opencode.jsonc`) by switching the entry to the object form:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    {
      "package": "github:galaxyproject/agentic-plugins",
      "options": { "packs": "all" }
    }
  ]
}
```

`"packs": "all"` enables `galaxy-dev-skills` and all ~69 Workflow Foundry
casts, including:

- **`pipeline-nextflow-to-galaxy`** — the direct Nextflow → Galaxy
  gxformat2 pipeline (with `nextflow-summary-to-galaxy-*`,
  `nextflow-test-to-galaxy-test-plan`, `nf-pipeline-to-galaxy-workflow` and
  friends)
- **`nf-to-galaxy`** (+ `nf-process-to-galaxy-tool`,
  `nf-subworkflow-to-galaxy-workflow`, `nf-pipeline-to-galaxy-workflow`)
- **`pipeline-galaxy-workflow-maturation`** and `mature-galaxy-workflow-for-iwc`
  for IWC submission

Every installed skill adds its description to the model's context each turn;
if you only need one workflow journey, list packs explicitly instead:

```jsonc
"options": { "packs": ["galaxy-mcp", "galaxy-skills", "foundry-skills"] }
```

Valid packs: `galaxy-mcp`, `galaxy-skills`, `galaxy-dev-skills`,
`foundry-skills`, or `"all"`.

Running from a local checkout (plain string `"plugins": ["~/src/agentic-plugins"]`)
instead of an installed package? Local paths load without an options object;
export `GALAXY_OPENCODE_PACKS=all` (or a comma-separated pack list) in the
shell that launches OpenCode to enable every pack.

## Step C · Verify and run

1. Run `opencode mcp list` — `galaxy` should show `connected` — then ask:

   ```
   Connect to Galaxy and tell me who I am.
   ```

   The agent calls `galaxy_get_user` and reports your Galaxy username.
2. Port a pipeline by asking in plain language, e.g. *"Use the
   `pipeline-nextflow-to-galaxy` skill to port this Nextflow pipeline at
   ./my-pipeline to a Galaxy workflow."* Skills load automatically when
   relevant, or mention one explicitly as `@pipeline-nextflow-to-galaxy`.

## Updates and removal

```bash
opencode plugin check     # report available updates
opencode plugin update    # apply them
opencode plugin remove github:galaxyproject/agentic-plugins
```

The bare `github:…` form stays on the version you installed. Use
`github:galaxyproject/agentic-plugins#main` to auto-update on startup and
every 24 hours instead.

<details>
<summary>Manual setup without the plugin</summary>

Point OpenCode at a clone of this repository — no plugin machinery needed:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "servers": {
      "galaxy": { "type": "local", "command": ["uvx", "galaxy-mcp"] }
    }
  },
  "skills": [
    "~/src/agentic-plugins/plugins/galaxy-skills/skills",
    "~/src/agentic-plugins/plugins/galaxy-dev-skills/skills",
    "~/src/agentic-plugins/plugins/foundry-skills/skills"
  ]
}
```

Skills are discovered from those roots (nested `SKILL.md` files included); the
MCP server inherits `GALAXY_URL` / `GALAXY_API_KEY` from the environment.

</details>

<details>
<summary>Troubleshooting</summary>

- **No `galaxy` server in `opencode mcp list`**: the plugin registers it at
  load time; run a session in the project (or `opencode service restart`)
  and check again. If `uvx` is missing, install uv — the plugin logs a
  warning when it cannot find it.
- **First install shows no skills**: package plugins install in the
  background on first startup; run `opencode plugin update` (or restart) and
  reload.
- **"Missing Galaxy URL and API key"**: the variables were not exported in
  the shell that launched OpenCode (common with GUI launchers). Export them
  or put them in a project `.env` file.
- **Server fails to start**: run `uvx galaxy-mcp` in a terminal to see the
  underlying error.
- **"Provided API key is not valid"**: the key belongs to a different Galaxy
  server or was revoked.
- **Duplicate skill IDs**: if you previously copied `galaxy-skills` into
  `~/.claude/skills` (an OpenCode compatibility source), remove that copy or
  accept that the plugin's registration loses the tie-break; identical IDs
  are deduplicated by ID.

</details>

# Authoring a layer

Read this before adding or changing anything under `assets/layers/`. A layer is a
folder of files copied into a scaffolded repo, plus a manifest that says how it plugs
into files other layers own. Every layer in this skill was proven green by
`scripts/e2e.ts` before it was saved; keep that true.

## Contents

1. Anatomy
2. The manifest (`layer.json`)
3. Fragments (`_scaffold/`)
4. Placeholders
5. Insert markers
6. Conventions every layer follows
7. Verification — the bar
8. Checklist

## 1. Anatomy

```
assets/layers/<layer>/
  layer.json                   # the manifest (not copied)
  _scaffold/                   # fragments merged into shared files (not copied)
    compose.yml                # services/volumes for docker-compose.yml
    ci-job.yml                 # one CI job, added to the aggregate gate
  apps/<app>/…                 # copied verbatim (after placeholder rendering)
  packages/<pkg>/…
  .agents/skills/<name>/SKILL.md   # copied; a .claude/skills symlink is created automatically
  docs/<subsystem>.md
```

Files are copied to the same relative path in the target repo. The scaffolder REFUSES
to overwrite an existing file, so a layer may only create new files. To change a file
another layer (or the foundation) owns, use the manifest's merge fields below — never
ship a second copy of it.

## 2. The manifest (`layer.json`)

```jsonc
{
	"description": "packages/jobs — BullMQ queue contract: names, payloads, enqueue helpers",
	"requires": ["redis", "logger"],          // layers added first (recursively)
	"presence": "packages/jobs/package.json", // optional; see below
	"envExample": "\n# ── Jobs ──\nREDIS_URL=redis://localhost:__REDIS_PORT__\n",
	"append": { ".gitignore": "# Expo\n.expo/\n" },
	"rootPackage": {                          // deep-merged into the root package.json
		"scripts": { "dev:services": "docker compose up -d --wait" },
		"devDependencies": { "dotenv-cli": "^11.0.0" },
		"workspaces": { "catalogs": { "react": { "react": "19.2.0" } } }
	},
	"packageJson": {                          // deep-merged into another workspace's package.json
		"apps/api/package.json": { "dependencies": { "@__SCOPE__/jobs": "workspace:*" } }
	},
	"inserts": [                              // text placed on the line(s) ABOVE a marker comment
		{ "file": "apps/api/src/server.ts", "marker": "// scaffold:server-shutdown", "text": "await closeQueues();" }
	],
	"agentsTree": [{ "path": "packages/jobs", "comment": "@__SCOPE__/jobs — queue contract shared by producers and the worker" }],
	"agentsStack": "- **Queues**: BullMQ on Redis (`packages/jobs`, `apps/worker`)",
	"agentsPatterns": "- **Jobs carry ids, not records.** …\n",
	"next": ["`bun run dev` starts Redis with the rest of the stack"]
}
```

- **`requires`** — what must exist first. Missing ones are added automatically; ones the
  repo already has are skipped. Shared infrastructure (Postgres, Redis, object storage)
  is its own layer so several layers can require it without adding it twice.
- **`presence`** — how `--add` tells the repo already has this layer, besides the
  `.scaffold.json` record. Defaults to the first `apps/*` or `packages/*` folder in the
  layer. **Set it explicitly** when the layer also ships files inside another layer's
  folder (e.g. an auth plugin under `apps/api/`), or when it has no apps/packages at all.
- **Merges are idempotent in spirit**: objects merge, arrays union, a later scalar wins.
  Two layers may declare the same root script with the same value.
- **`inserts` fail loudly** if the target file exists but the marker does not; they are
  skipped silently when the file does not exist (the target layer is not installed).
  Inserted text is indented to the marker's indentation.

## 3. Fragments (`_scaffold/`)

**`compose.yml`** — a mini compose file with `services:` and optionally `volumes:`. It is
merged as TEXT (comments survive) into the root `docker-compose.yml`, which is created on
first use. Every service: a pinned image, `container_name: __NAME__-<svc>`, a host port
from a placeholder with an env override (`"${REDIS_PORT:-__REDIS_PORT__}:6379"`), a
named volume `__NAME__-<svc>-data`, and a healthcheck (so `docker compose up --wait`
means ready).

**`ci-job.yml`** — one job, indented two spaces as under `jobs:`, preceded by a comment
saying what it proves. It is inserted before the aggregate gate and added to its
`needs`. Follow the foundation's job shape: `needs: gate`,
`if: needs.gate.outputs.run == 'true'`, `timeout-minutes: 10` on the job and `9` on each
step, `./.github/actions/setup`, and `./.github/actions/hang-diagnostics` with
`if: failure()` last.

## 4. Placeholders

Rendered in every copied file, every fragment and the manifest itself:

| Placeholder | Value |
|---|---|
| `__SCOPE__` | npm scope without `@` — packages are `@__SCOPE__/<name>` |
| `__NAME__` | project name (kebab-case) |
| `__BUN_VERSION__` | the pinned Bun version |
| `__V_BIOME__`, `__V_TYPESCRIPT__`, `__V_ZOD__`, `__V_TYPES_BUN__`, `__V_TURBO__`, `__V_PREK__` | the versions pinned in the root catalogs |
| `__PG_PORT__`, `__REDIS_PORT__`, `__S3_PORT__`, `__S3_CONSOLE_PORT__` | local service ports, derived per project |
| `__API_PORT__`, `__WORKER_PORT__`, `__WEB_PORT__` | local app ports, derived per project |
| `__DESCRIPTION__` | foundation only |

Any `__UPPER_CASE__` token left after rendering fails the scaffold. A new placeholder
needs a change to `scripts/scaffold.ts` (`PORT_BASES` for a port).

`biome.jsonc` files use `https://biomejs.dev/schemas/__V_BIOME__/schema.json`.
Dependencies shared with the foundation use the catalogs (`"zod": "catalog:general"`,
`"typescript": "catalog:typescript"`, `"@types/bun": "catalog:types"`,
`"@biomejs/biome": "catalog:general"`); a layer's own third-party dependencies use caret
ranges of the versions it was verified with. When two layers share a third-party
dependency (React, TanStack Query), put it in a named catalog via `rootPackage`
(`workspaces.catalogs.<name>`) and reference `catalog:<name>` from both.

## 5. Insert markers

Markers are comments a layer ships so that LATER layers can plug in. Current markers:

| File | Marker | Insert |
|---|---|---|
| `turbo.jsonc` (root) | `// scaffold:integration-env` | `"VAR_NAME",` — env the integration suites need |
| `apps/api/turbo.jsonc` | `// scaffold:env-passthrough` | `"VAR_NAME",` — env the API reads |
| `apps/api/src/lib/env.ts` | `// scaffold:env-schema` | `VAR: optionalString,` (inside the zod object) |
| `apps/api/src/lib/env.ts` | `// scaffold:env-required-in-deploy` | `"VAR",` |
| `apps/api/src/main.ts` | `// scaffold:main-preboot` | statements run before the app is imported (secrets, `migrate`) |
| `apps/api/src/server.ts` | `// scaffold:server-imports` | import lines |
| `apps/api/src/server.ts` | `// scaffold:server-startup` | after `createApp()`, before `Bun.serve` |
| `apps/api/src/server.ts` | `// scaffold:server-shutdown` | after `server.stop()` — close what you opened |
| `apps/api/src/app.ts` | `// scaffold:app-imports` | import lines |
| `apps/api/src/app.ts` | `// scaffold:app-plugins` | `.use(plugin)` lines in the app chain |
| `apps/api/src/lib/serve.ts` | `// scaffold:serve-imports` | import lines |
| `apps/api/src/lib/serve.ts` | `// scaffold:serve-consts` | consts built once, before the options object |
| `apps/api/src/lib/serve.ts` | `// scaffold:serve-overrides` | `key: value,` lines merged over `Bun.serve`'s defaults |
| `apps/api/src/modules/v1/v1.module.ts` | `// scaffold:v1-imports` | import lines |
| `apps/api/src/modules/v1/v1.module.ts` | `// scaffold:v1-modules` | `.use(module)` lines |
| `.github/workflows/ci.yml` | `# scaffold:ci-jobs` | (use `_scaffold/ci-job.yml`) |
| `docker-compose.yml` | `# scaffold:services` / `# scaffold:volumes` | (use `_scaffold/compose.yml`) |

A layer that owns an app others extend should ship markers at its own extension points
and document them in its AGENTS.md. Never remove a marker; an inserted line goes ABOVE
it, so the marker stays last and later layers keep working.

## 6. Conventions every layer follows

The foundation's AGENTS.md is the rulebook; a layer is a worked example of it.

- **Workspace shape**: `package.json` (`private`, `type: module`, named subpath
  `exports` pointing at `.ts` source, scripts `fmt`/`lint`/`check --error-on-warnings`/
  `typecheck`/`test`, plus `test:integration` when it has integration suites),
  `tsconfig.json` extending `@__SCOPE__/tsconfig/…`, `biome.jsonc` (`"extends": "//"`,
  `"root": false`, `files.includes`), `AGENTS.md`, and `CLAUDE.md` = `See @AGENTS.md`.
  An app also gets `turbo.jsonc` listing every env var it reads.
- **Bun everywhere**: every script and doc command uses `bun`/`bunx`; never npm, npx,
  pnpm, yarn or node. A JavaScript CLI with a `node` shebang runs as `bun --bun <cli>`
  in package scripts (`"typecheck": "bun --bun tsc --noEmit"`), because the root
  bunfig's `[run] bun = true` does not reach turbo's per-package working directories.
  `scripts/bun-only.contract.test.ts` (foundation) fails the build otherwise, including commands in workflows, hooks and Dockerfiles; a CLI that
  truly cannot run on Bun is listed in its `NODE_REQUIRED` map with the reason — ask for
  that in your report rather than editing the foundation.
- **No `node:` imports at all** — that test fails on any of them. File I/O is
  `Bun.file` / `Bun.write` / `Bun.Glob`; a path is
  `Bun.fileURLToPath(new URL("../x", import.meta.url))`, which resolves `..` and
  normalizes separators without a path module Bun does not ship. `import.meta.dir` is
  the module's own folder. A directory needs `stat()` (`Bun.file(dir).exists()` is
  false for one), and a symlink needs the OS (`Bun.spawn(["ln", "-s", …])`).
- **Code**: Result-returning services/SDKs, errors thrown only at the edge that owns a
  failure channel, decision logic in tested `*.pure.ts`, no `any`, no barrels, no
  module-scope side effects (lazy singletons), injected collaborators, no env reads in
  packages (except a lazy, documented one at the composition root), structured logging
  through `@__SCOPE__/logger`, zod at boundaries, `Record<Union, …>` tables.
- **One example per layer**, small and complete, showing the whole slice with tests at
  each level — named so it is obviously an example to rename (`notes`, `example`).
- **Guardrails ship with the layer**: if the layer has a rule nothing else enforces,
  it ships the contract test for it (see `references/guardrails.md`).
- **Integration tests** are `*.integration.test.ts`, skipped unless
  `RUN_INTEGRATION === "1"`, and own their data (random ids, cleanup in `afterAll`).
  Their env vars are inserted into the root turbo `test:integration` pass-through list.
- **Docs**: the layer's AGENTS.md says what it is, commands, layout, usage, rules (with
  the why), testing, and what is deliberately not wired. A larger subsystem also ships
  `docs/<subsystem>.md`.
- **Generator leftovers never ship**: no sample assets, no second linter, no unused test
  runner, no empty README.

## 7. Verification — the bar

A layer is done when ALL of these pass, run from the skill folder:

```bash
bun scripts/e2e.ts --layers <layer> --name e2e-<layer> [--services]          # alone
bun scripts/e2e.ts --layers <layer>,<everything it composes with> --name e2e-<layer>-all [--services]
```

`e2e.ts` scaffolds a throwaway project, installs, formats, runs `bun run verify` (Biome
check + whole-repo `biome ci` + typecheck + every test + contract tests), and with
`--services` brings the compose stack up, migrates, and runs `bun run test:integration`.
Also check:

- the format step changed nothing but import order / the root `package.json`
  (`bunx biome check --write` output says "No fixes applied" or only those);
- `--add <layer>` onto a foundation-only repo produces the same green result;
- anything runnable was actually run (a server answered a request, a worker processed a
  job, a build produced output) — tests passing is necessary, not sufficient;
- `bun test` in `scripts/` still passes if you touched the scaffolder.

## 8. Checklist

- [ ] files only under `apps/`, `packages/`, `docs/`, `.agents/`, plus `_scaffold/` fragments
- [ ] `layer.json`: description, requires, presence (if needed), env, merges, AGENTS entries, next
- [ ] every env var: app env schema + `.env.example` + turbo pass-through (+ integration list)
- [ ] AGENTS.md + CLAUDE.md for every new workspace
- [ ] example module with unit, contract and (if infra) integration tests
- [ ] e2e green alone, with its neighbours, and via `--add`
- [ ] the matching `references/*.md` updated so SKILL.md's table stays true

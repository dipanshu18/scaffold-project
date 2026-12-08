# @__SCOPE__ Monorepo

> __DESCRIPTION__

Turborepo + Bun monorepo with shared tooling under the `@__SCOPE__` scope. Root package: `@__SCOPE__/source`.

## Stack

- **Runtime / package manager**: Bun __BUN_VERSION__ (pinned in `packageManager`; CI and a pre-push hook hold everyone to it)
- **Build orchestration**: Turborepo (`turbo.jsonc`)
- **Linting / formatting**: Biome (rules in `@__SCOPE__/biome-config`, root `biome.jsonc`)
- **TypeScript**: shared configs in `@__SCOPE__/tsconfig`
- **Git hooks**: prek — biome on commit; Bun version, whole-repo biome and typecheck on push

<!-- Add a line per layer as it is scaffolded: API framework, database + ORM, queue, web framework, mobile. -->

## Directory Structure

```
apps/                   # deployable things — one folder per app
packages/
  biome-config/         # @__SCOPE__/biome-config — the lint + format rules (root.jsonc)
  tsconfig/             # @__SCOPE__/tsconfig — tsconfig.base.json, tsconfig.react.json, tsconfig.native.json
  types/                # @__SCOPE__/types — Result / AsyncResult
scripts/                # repo-level scripts and repo-wide contract tests
docs/                   # one file per subsystem: architecture, diagrams, runbooks
.agents/                # rules/ and skills/ for every coding agent (single source)
.claude/                # symlinks into .agents/ only — never a real file
```

<!-- Keep this tree current. One line per app and package saying what it is and anything
     surprising about it (not deployed the usual way, internal-only, browser-safe, …). -->

## Commands

```bash
bun install          # also installs the git hooks
bun run dev          # every app's dev task
bun run check        # biome, per workspace
bun run typecheck    # tsc --noEmit, per workspace + root scripts/
bun run test         # bun test, per workspace + root scripts/
bun run verify       # everything CI runs, in order
```

## Key Patterns

- **Operations that can fail return `Result`, they do not throw.** DB services, external SDK calls and workflows return `AsyncResult<T>` from `@__SCOPE__/types/result` (`ok(data)` / `err(message)`). Throwing belongs to the edge that owns a failure channel: an HTTP handler throws an `ApiError` the global error handler renders; a queue processor throws so the queue retries.
- **Decision logic lives in `{name}.pure.ts`.** No I/O, no framework, no clock or randomness (inject `now`), so its test needs no mocks. The cognitive-complexity lint rule is an error on purpose: the fix is extraction, never a suppression.
- **No barrel exports.** Import the file you mean. A package exposes named subpath exports that each point at one file (`@__SCOPE__/types/result`).
- **Packages ship TypeScript source.** No build step: `exports` point at `.ts` files and the consuming app's bundler compiles them. `tsc` is `--noEmit` everywhere.
- **Packages never read `process.env`.** Config and collaborators (fetch, clock, logger) are injected by the app; that is also the test seam.
- **Validate at the boundary.** Request bodies, env and external payloads are parsed with zod where they enter; inner layers take typed values and do not re-validate.
- **Make the wrong thing fail the build.** A union-keyed table is a `Record<Union, …>` so a new member is a compile error until handled. A rule nothing in the type system can see gets a `*.contract.test.ts` that scans the source for it.
- **Safety gates fail closed and read `DEPLOYMENT_ENVIRONMENT`**, never `NODE_ENV`. Unknown means not-production.
- **Colocate tests** — `{name}.test.ts` next to `{name}.ts`.
- **TDD** — write the failing test first, then implement to pass.

<!-- Below this line, record each subsystem's load-bearing decisions as they are made:
     what the rule is, WHY it exists, and what must never be "fixed". One bullet per
     subsystem, linking to docs/{subsystem}.md for the full design. -->

## File Naming Conventions

Files are kebab-case; the suffix says what the file is.

| Type                | Pattern                                               | Example                                              |
| ------------------- | ----------------------------------------------------- | ---------------------------------------------------- |
| Pure logic          | `{name}.pure.ts`                                      | `invoice-totals.pure.ts`                             |
| Schema / validation | `{domain}.schema.ts`                                  | `projects.schema.ts`                                 |
| Service             | `{domain}.service.ts`                                 | `projects.service.ts`                                |
| Types               | `{domain}.types.ts`                                   | `projects.types.ts`                                  |
| Tests               | `{name}.test.ts` / `.test.tsx`                        | colocated next to source                             |
| Contract tests      | `{rule}.contract.test.ts`                             | `write-gate.contract.test.ts`                        |
| Integration tests   | `{name}.integration.test.ts`                          | skipped unless its env is present                    |
| Test support        | `{name}.mock.ts` / `.fixtures.ts` / `test-helpers.ts` | never `*.test.ts`, so the runner does not collect it |

<!-- Add the rows for the layers this repo has (route modules, data hooks, queue processors, sheets). -->

## Rules

1. Never use `any` — type everything; prefer discriminated unions over booleans and optional fields.
2. Biome for all linting and formatting; warnings fail (`--error-on-warnings`) at every catch point.
3. **Bun everywhere** — runtime, package manager, test runner, script runner. No npm/npx/pnpm/yarn/node in any script or doc. No `node:` import is allowed anywhere: file I/O is `Bun.file` / `Bun.write` / `Bun.Glob`, and a path is `Bun.fileURLToPath(new URL("../x", import.meta.url))` (the URL resolves `..`; Bun ships no path module). `Bun.file(dir).exists()` is false for a directory — use `stat()`. A JavaScript CLI in a package script runs as `bun --bun <cli>` (its `node` shebang would otherwise win); `scripts/bun-only.contract.test.ts` enforces both, in package scripts and in workflow/hook/Dockerfile commands.
4. No barrel exports — import directly from source files.
5. Colocate tests next to source files.
6. Commits + PRs: `<gitmoji> <type>(<scope>): <description>`, explicit-path `git add`, PR body from `.github/PULL_REQUEST_TEMPLATE.md`, and **no AI attribution**. Full rule: **`.agents/rules/git-commits-and-prs.md`**
7. Agent rules and skills live in **`.agents/`** (`.agents/rules/<name>.md`, `.agents/skills/<name>/SKILL.md`) — the single source for every agent. `.claude/rules/` and `.claude/skills/` hold only relative symlinks into it (`ln -s ../../.agents/rules/<name>.md .claude/rules/<name>.md`); never write a real file there.
8. Docs describe the code as it is. A change that makes a line in an `AGENTS.md` false updates that line in the same commit — agents follow docs literally, so a stale one is worse than none.

## Adding a New Shared Package

1. Create `packages/{name}/` with `package.json` (name: `@__SCOPE__/{name}`, `"private": true`, `"type": "module"`).
2. `exports`: one named subpath per public file, pointing at the `.ts` source. No `"."` barrel unless the package has a single entry point.
3. `tsconfig.json` extending `@__SCOPE__/tsconfig/tsconfig.base.json`; `biome.jsonc` with `"extends": "//"`, `"root": false` and `files.includes: ["src/**/*"]`.
4. Scripts: `fmt`, `lint`, `check` (with `--error-on-warnings`), `typecheck`, `test`.
5. Shared dependency versions go in a root `workspaces.catalogs` entry and are referenced as `catalog:<name>`; internal deps are `workspace:*`.
6. Add `AGENTS.md` (purpose, commands, layout, usage, rules) and a one-line `CLAUDE.md` (`See @AGENTS.md`).
7. Run `bun install` from the root, then add the package to the tree above.

## Adding a New App

1. Create `apps/{name}/` with the same `package.json` / `tsconfig.json` / `biome.jsonc` shape, plus a `dev` script.
2. If it reads env, give it a `turbo.jsonc` whose `dev.passThroughEnv` lists every variable — turbo's strict env mode drops the rest.
3. Add `AGENTS.md` + `CLAUDE.md`, then add the app to the tree above.

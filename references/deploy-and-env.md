# Deploy, environment and secrets

Read this before a project's first deploy, and before adding its second environment
variable.

## Contents

1. One image, every environment
2. The service image: one compiled binary
3. Boot order
4. Environment variables
5. Secrets
6. Migrations on deploy
7. CI gates
8. Infrastructure as code

## 1. One image, every environment

Build an image once and promote it through staging to production. Most platforms
deduplicate a build across environments (same service, same commit → one image), so
**nothing environment-specific may be baked into a build**:

- Servers read env at runtime — fine.
- Browser bundles inline `import.meta.env.VITE_*` at BUILD time. An environment-specific
  value read that way ships whichever environment built first — a staging page talking to
  the production API. Serve browser config at runtime instead (a `/runtime-config` script
  loaded before the app; see `web-app.md`). Build-time inlining is only for values
  identical everywhere (the version).
- Mobile builds are per profile, so `EXPO_PUBLIC_*` is fine *within* a profile.

## 2. The service image: one compiled binary

The `api` layer ships the pattern (`apps/api/Dockerfile`): install in a build stage,
`bun build --compile` the production entry, copy only the binary into a slim base,
run as a non-root user. Build context is the repo root, trimmed by `.dockerignore`.

- No `node_modules` in the image: smaller, faster to start, nothing to resolve at runtime.
- Anything read off disk relative to a module breaks inside the binary (it lives in a
  virtual filesystem). Embed it — `import favicon from "./favicon.ico" with { type: "file" }`
  — or `COPY` it beside the executable (migrations).
- An optional native addon a dependency `try/catch`es is passed as `--external`.
- A package used by the web framework only must never be imported by server code, or it
  lands in the binary; inject it from the app that needs it instead.
- Run the production images locally (a `release` compose profile) before trusting them.

## 3. Boot order

`src/main.ts` is the production entry and exists because static imports are hoisted.
Anything that must happen BEFORE the app module is evaluated lives here, with the app
imported dynamically afterwards:

```ts
if (process.argv[2] === "migrate") {
	await import("@scope/db/migrate"); // `<binary> migrate` — the pre-deploy step
} else {
	await loadSecrets("api"); // populate process.env from the secret store
	await import("./server");
}
```

`server.ts`: tracing import first (`./instrument`, which validates env for the SDK — see the `observability` layer's skill) → validate env (throw on a bad deploy) → build the
app → listen → register SIGTERM. Shutdown stops accepting, drains in-flight work under a
timeout shorter than the platform's SIGTERM→SIGKILL grace, closes sockets/queues/DB in
reverse order of opening, and is idempotent (a second signal does nothing).

## 4. Environment variables

**Per app** (shipped in the `api` layer, `src/lib/env.ts`): zod schema, parsed lazily on
first `getEnv()`, cached, with `parseEnv(record)` exported for tests. Empty string means
unset. Integration variables are optional and asserted at the call site with
`requireEnv()`; a `REQUIRED_IN_DEPLOY` list turns "optional locally" into "crash at
boot when deployed".

**Every variable is registered in three places**, and a test should hold them equal:
the app's env schema, the root `.env.example` (with a safe local value or empty), and
the owning app's `turbo.jsonc` `passThroughEnv` — turbo runs tasks in strict env mode
and silently drops anything unlisted.

**When there are several services**, promote the per-app schemas into a registry package:

```ts
export interface EnvVarSpec {
	schema: z.ZodTypeAny;
	provision: readonly Service[];       // the platform injects it into these services
	validate: readonly Service[];        // these services' zod schema reads it
	secret?: readonly Service[];         // loaded from the secret store at boot instead
	requiredInDeploy?: readonly Service[];
	external?: boolean;                  // set by the platform itself (PORT, NODE_ENV)
	description?: string;
}
export const ENV_REGISTRY = { DATABASE_URL: { … }, … } as const satisfies Record<string, EnvVarSpec>;
```

Each app builds its schema with `buildServiceSchema("api")`; the infrastructure code
builds each service's env with a function whose return type is derived from the registry,
so a missing or misspelled variable is a `tsc` error before anything deploys. Tests over
the registry: every validated var is documented in `.env.example`, is provisioned or
secret or external, is in turbo's pass-through list; nothing is both provisioned and a
secret; every credential-shaped name (`/(KEY|SECRET|TOKEN|PASSWORD)/`) is a secret.

**"Is this a deploy?"** is `DEPLOYMENT_ENVIRONMENT ∈ {"production","staging"}`, never
`NODE_ENV`. Gates that differ by environment fail closed on an unknown value.

## 5. Secrets

- Never committed: `.env*` gitignored except `.env.example`; signing keys and keystores
  gitignored by extension.
- Prefer a secret manager loaded at boot over the hosting platform's variable store: the
  platform then holds only a bootstrap identity (IP-restricted where possible), and every
  other credential has one home with an audit log. The loader writes only the keys the
  registry assigns to that service, logs key NAMES never values, and fails closed when
  deployed without its bootstrap.
- Log nothing secret, ever. A server app's `noConsole` lint rule exists because a stray
  `console.log` on a request path is how a bearer token reaches a log.

## 6. Migrations on deploy

- The migrator ships inside the service binary and runs as the platform's **pre-deploy**
  command (`/app/api migrate`), so schema changes apply before the new process takes
  traffic. If several services deploy independently, each runs it; an advisory lock makes
  concurrent attempts queue.
- Migrations are **expand → migrate → contract** across releases: never drop or rename
  what the currently running version reads.
- Never run migrations against a deployed database by hand or from an agent.

## 7. CI gates

The foundation's `ci.yml` is the template. What makes it trustworthy:

- **One aggregate required check** (`CI`) that `needs` every job and fails on
  `failure`, `cancelled` OR `skipped`. Require only that one in the branch ruleset — a job
  left out of `needs` runs but gates nothing; a skipped required check counts as passing.
- **Drafts get a red `CI`, not a skipped one**, decided from the PR's live draft state.
- **Matrix with `fail-fast: false`** so a PR sees every failure at once.
- **Step and job timeouts** on everything, plus a hang-diagnostics step on failure.
- **Only `typecheck` is cached** (and only with its `^typecheck` edge). Tests never are.
- **No `push: main` run** — a merge is a commit that already passed. Run on push only for
  a branch a deploy platform waits on.
- **Database jobs** migrate a fresh database, regenerate and `git diff --exit-code` the
  migrations (schema drift), and run the integration suites (the `db` layer enables this).
- **Release branches**: a deploy platform that waits for check suites on the release
  branch gets a real gate; never cancel an in-progress run on that branch.

## 8. Infrastructure as code

Declare services, databases and domains in code checked into the repo (a `.infra/`
folder, typechecked by CI), and apply it from CI on the branch that maps to each
environment. A function that refuses to evaluate for an unknown environment keeps a
stray apply from creating one. Destructive changes need an explicit flag that CI never
passes. Each service's watch paths list every workspace package it depends on, or a
change to that package deploys nothing.

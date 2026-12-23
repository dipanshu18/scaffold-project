---
name: scaffold-project
description: Scaffolds a new TypeScript project (or adds a layer to one) as a Bun + Turborepo monorepo with production-grade conventions already wired in — Biome lint gates that fail on warnings, git hooks, a CI pipeline with a single aggregate gate, strict TypeScript, Result-based error handling, pure-logic extraction, contract tests, colocated tests, agent docs (AGENTS.md / CLAUDE.md), and verified templates for an Elysia API, a generated typed API client, a Drizzle/Postgres database package, structured logging, BullMQ queues + an internal worker, Redis + cache-aside, Socket.IO realtime, S3-compatible object storage, React Email, SMS and voice calls through Twilio (opt-outs, signed webhooks, a non-production test-number gate), web and mobile component libraries, display formatting, phone numbers and brand assets, plus written guidance for web (TanStack Start), mobile (Expo), external SDKs, AI workflows and deployment. Use this whenever the user wants to start, bootstrap, set up, initialise or scaffold a new app, service, monorepo, backend, API, SaaS or side project; asks for a project template, boilerplate or starter with best practices, guardrails, architecture or folder structure; or wants to add an API, database, worker, web app or mobile app to a repo that follows these conventions — even if they never say "scaffold".
---

# Scaffold a project

These conventions come from a production monorepo (several apps, many packages) and
were kept because each one prevented a real failure. The skill ships two things:

- **Templates** in `assets/`, copied by `scripts/scaffold.ts` — the foundation and every
  layer under `assets/layers/`. Each was generated, installed and run green (`bun run
  verify`; plus real Postgres/Redis/MinIO runs for the layers that own them) before it
  was saved here. Prefer them over writing the same files by hand: they encode details
  that are easy to get subtly wrong.
- **References** in `references/` for what is too framework-version-sensitive to template
  (web, mobile) and for cross-cutting practice (guardrails, deployment, external SDKs,
  how to author a new layer).

## What gets laid down

**Foundation** — Bun workspaces + catalogs, Turborepo, Biome, strict tsconfig, prek hooks,
GitHub Actions with one aggregate gate, PR/commit rules, root + per-workspace AGENTS.md,
`Result`/`AsyncResult`, the toolchain-pin / lint-gate / bun-only contract tests.

| Layer | What it adds | Requires |
|---|---|---|
| `logger` | Structured JSON-lines logging; the one module allowed to touch the console | — |
| `api` | Elysia API: `/api/v1`, OpenAPI, one error handler, zod bodies, env validation, pagination, single-binary Dockerfile, an example module tested at every layer | `logger` |
| `api-client` | Typed client generated from the API spec (openapi-fetch + react-query) | `api` |
| `db` | Drizzle + Postgres: schema, `Result` services, migrations, seeds, browser-safe `./pure`, local compose, CI migration job | — |
| `redis` | The ONE place Redis connections are configured (ioredis profiles); local compose + integration job | — |
| `jobs` | BullMQ queue contract: names, payloads, one enqueue helper per queue, lazy connection, dedup/retry policy, contract test | `redis`, `logger` |
| `worker` | Internal-only BullMQ service: injectable processors, pinned registry, idempotent scheduler, health port, single-binary Dockerfile, `docs/worker.md` | `jobs`, `logger` |
| `cache` | Cache-aside over Redis: namespaced keys, TTL policy, `remember()` that never fails its caller | `redis`, `logger` |
| `realtime` | Socket.IO on Bun's engine: typed events, room keys, optional Redis adapter, publisher for workers; mounted onto `apps/api` | `api`, `redis`, `logger` |
| `storage` | S3-compatible objects over Bun's `S3Client`: derived keys, presigned URLs, tenant/record scopes, local MinIO | `logger` |
| `email` | React Email templates + Mailer: Resend deployed, console locally, memory in tests | `logger` |
| `telephony` | Texts and calls: Twilio deployed, console locally, memory in tests; opt-outs (STOP/START), test-number gate outside production, signed webhooks for inbound texts, calls and delivery status, escaped TwiML | `api`, `phone`, `logger` |
| `ui` | Web component library: Base UI primitives, Tailwind v4 tokens, cva variants, one subpath export per component, conventions contract test, the `ui-taste` skill | — |
| `ui-mobile` | React Native kit: Screen frame, Text, Button, Card, Spinner over uniwind tokens, generated exports map, conventions contract, the `mobile-ui` skill | — |
| `format` | Framework-free display formatting: relative time, day labels, clock times, zone-safe day/week windows | — |
| `phone` | Parse free text against a region, store E.164, format for display (libphonenumber-js) | — |
| `brand-assets` | One SVG brand mark → favicons and app icons, plus the workflow skill | — |
| `figma` | Project-scope Figma MCP config + the `figma-mcp` skill | — |
| `observability` | OpenTelemetry guidance: the `observability` skill (OTLP traces/logs/metrics on Bun + Elysia + TanStack Start, the Bun instrumentation traps, alerts as code) | — |
| `posthog` | PostHog analytics for the TanStack Start web app: the `posthog-tanstack-start` skill (PostHog's own integration workflow) | — |

**References** (written guidance, not copied files):

| Reference | Covers |
|---|---|
| `references/web-app.md` | TanStack Start + React + Tailwind v4 app, routing, data, the UI package's conventions |
| `references/mobile.md` | Expo Router app, offline outbox, mobile UI package, API client |
| `references/worker.md` | Queue design behind `jobs`/`worker`: ids, dedup, retries, fan-out, shutdown |
| `references/integrations.md` | External SDKs, write gates, AI workflows |
| `references/deploy-and-env.md` | Images, boot order, env registry, secrets, migrations on deploy, CI design |
| `references/guardrails.md` | Turning a rule into a type, lint rule or contract test |
| `references/layer-authoring.md` | Adding a layer: manifest, fragments, markers, verification bar |

## Workflow

### 1. Settle the shape — briefly

Get the project name (kebab-case), the npm scope (defaults to the name), a one-line
description, the target directory, and which layers it needs now. Infer what you can from
the request, then ask only what you cannot, in one round.

| The request sounds like | Start with |
|---|---|
| "an API with Postgres" | `api,db` (+ `api-client` the moment a frontend is planned) |
| a backend SaaS / product | `api,api-client,db,redis,jobs,worker,email,storage` |
| a web app on top of that API | add `ui`; follow `references/web-app.md` |
| a mobile app | add `ui-mobile,format,phone`; follow `references/mobile.md` |
| live updates / notifications | add `realtime` |
| texting, SMS codes, phone calls, IVR | add `telephony` |
| caching, rate limits, sessions | add `cache` |
| anything with a brand | add `brand-assets`; `figma` if a designer hands over frames |
| product analytics on the web app | add `posthog`, then run its skill in `apps/web` |
| tracing, metrics or log shipping | add `observability`; follow its skill to build `packages/otel` |

Do not build layers nobody asked for: `--add` exists. If the user's stack differs
(another ORM, another HTTP framework), keep the foundation and the principles, build that
layer by hand, and say which template you did not use.

### 2. Run the scaffold

```bash
bun <skill-dir>/scripts/scaffold.ts --list                          # layers and what they require
bun <skill-dir>/scripts/scaffold.ts --name acme --scope acme \
    --description "Acme — invoicing for small studios." --with api-client,db --dry-run
bun <skill-dir>/scripts/scaffold.ts --name acme --scope acme \
    --description "Acme — invoicing for small studios." --with api-client,db
```

Into an existing repo created by this skill: `bun <skill-dir>/scripts/scaffold.ts --add db --dir .`

The script resolves current package versions (newest stable release old enough to pass
the 3-day install quarantine in `bunfig.toml`; TypeScript is capped below the native-
compiler major because codegen still needs the JS compiler API), pulls in required layers,
merges root scripts / `.env.example` / AGENTS.md / docker compose / CI jobs, gives local
services per-project ports, and refuses to overwrite any existing file. It needs network
access and Bun.

### 3. Install and prove it is green

```bash
cd acme
git init -b main                  # before install, so prek installs the hooks
bun install
bunx biome check --write .        # absorbs import-order and formatting changes from the
                                  # resolved Biome version and the chosen scope name
bun run verify                    # check + whole-repo biome ci + typecheck + test
```

`verify` must pass before any feature work. If it fails, fix the cause — do not loosen a
lint rule or skip a test to get there.

Then run the real services once, because a unit suite cannot prove a connection string:

```bash
cp .env.example .env.local        # only if the project has docker-compose.yml
bun run dev:services              # Postgres, Redis, MinIO as the layers require
bun run db:migrate                # `db` (layers ship schema, never migrations)
bun run db:generate               # create the first migration, then commit it
bun run test:integration          # real Postgres / Redis / MinIO suites
```

`--services` in the skill's own e2e script does exactly this for a throwaway project:

```bash
bun <skill-dir>/scripts/e2e.ts --layers api-client,db --name e2e-db --services
```

### 4. Wire what templates deliberately leave open

Templates fail closed rather than guess at your product:

- **`realtime`** refuses every socket until `authenticate` in
  `apps/api/src/realtime/index.ts` is wired to the same session lookup the HTTP guard
  uses. That is intentional — an id the client chose is self-issued identity.
- **`worker`** ships an example processor with inert dependencies. Replace
  `defaultDeps()` with the real services, keep the injectable shape, and add one
  `WORKER_DEFS` entry per queue (concurrency justified in a comment).
- **`email`** needs `EMAIL_FROM`; leave `RESEND_API_KEY` empty locally to read mail in
  the log. Set `DEPLOYMENT_ENVIRONMENT` so non-production subjects are marked.
- **`telephony`** prints texts and calls locally; set both Twilio credentials and
  `TWILIO_FROM_NUMBER` to send for real (outside production only
  `TELEPHONY_TEST_NUMBERS` are reached). Webhooks are refused until
  `TWILIO_AUTH_TOKEN` and `TELEPHONY_WEBHOOK_BASE_URL` are set. Its opt-out store is a
  memory stand-in that refuses to deploy: back it with a durable table first.
- **`storage`** needs the `S3_*` variables; the local MinIO healthcheck creates the
  `files` bucket.
- **`ui-mobile`** needs uniwind wired in the Expo app (Metro + Babel + the types reference) and `@<scope>/ui-mobile/styles.css` imported once in the root layout.
- **`cache`** is built once at the composition root
  (`createRedisClient("cache") ? createCache(...) : null`) and passed down.
- **Auth, deployment target and a secret manager are not included.** They are
  product-specific; `references/deploy-and-env.md` covers the deploy side.

### 5. Add the reference-only layers the project needs

For web or mobile, read the matching reference first. Create the app with the framework's
current generator, then reshape it to the reference's layout and rules, and give it the
same per-package files every workspace has: `package.json` with
`fmt`/`lint`/`check --error-on-warnings`/`typecheck`/`test`, `tsconfig.json` extending
the shared config, a `biome.jsonc` with `"extends": "//"`, a `turbo.jsonc` listing the env
it reads, and `AGENTS.md` + a one-line `CLAUDE.md`. Delete generator leftovers (sample
pages, a second linter, an unused test runner, stale READMEs). Then `bun run verify` again.

### 6. Replace the examples

The `api` and `db` layers each carry one example domain (`notes` / `note`) that shows the
whole slice with tests at every layer; `jobs`/`worker` carry a `report-sweep` queue. Rename
them to the project's first real domain, or delete them once a real module exists — leave
no `note` in a shipped product. Fill in the root AGENTS.md: the description, and a Key
Patterns bullet for every load-bearing decision made while building (what the rule is,
why, and what must never be "fixed").

### 7. Report

Tell the user what was created, which layers came from templates and which were written
from references, the exact verification you ran and its result, and what is deliberately
not wired yet (auth, deploy target, secret manager, realtime handshake, durable opt-out store) with the reference
that covers it. Do not commit or push unless asked; if asked, follow the repo's own
`.agents/rules/git-commits-and-prs.md`.

## The principles, briefly

These are what the templates and references implement. When a situation is not covered,
reason from them.

1. **Make the wrong thing fail the build.** Type first (`Record<Union, …>`, required
   decisions, discriminated unions), then lint, then a `*.contract.test.ts` that scans the
   source; prose in AGENTS.md is the last resort. → `references/guardrails.md`
2. **Failure is a value below the edge, an exception at it.** Services and SDKs return
   `Result`; the HTTP layer throws a typed `ApiError` that one handler renders; a queue
   processor throws so the queue retries.
3. **Decisions are pure.** Logic lives in `{name}.pure.ts` with no I/O, clock or framework,
   tested without mocks. The complexity lint rule is the trigger, never a suppression.
4. **Validate at the boundary, once.** zod on request bodies, env and external payloads;
   inner layers take typed values. Strict objects: an unknown key is an error, not ignored.
5. **Nothing happens at import time.** Lazy singletons for env, DB, queues, Redis, clients;
   apps are built by functions. Imports stay free, tests stay fast.
6. **Inject collaborators; packages never read env.** Config, fetch, clock, logger and
   storage clients are passed in — that is also the test seam.
7. **One source of truth per fact.** Types derived from schemas and specs, unions from
   `as const` tuples, browser-safe constants in a `./pure` entry both sides import, room
   names and object keys built by one helper.
8. **Fail closed.** Unknown environment means not production; optional integrations
   degrade, required ones crash at boot; gated writes skip rather than error; an
   unauthenticated socket is refused, not trusted.
9. **Structure says what a file is.** Feature modules over layers-by-type; kebab-case with
   role suffixes (`.service.ts`, `.schema.ts`, `.pure.ts`, `.dialog.tsx`); no barrels;
   colocated tests; no empty folders.
10. **Docs are for agents and are kept true.** Every workspace has an AGENTS.md (purpose,
    commands, layout, rules, why); a change that makes a line false fixes it in the same
    commit.

## Maintaining this skill

The templates are only valuable while they are green. After changing anything in
`assets/` or `scripts/`:

```bash
bun <skill-dir>/scripts/e2e.ts --layers <everything> --name e2e-all --services
bun test ./scripts
```

Update `MAX_MAJOR` in `scripts/scaffold.ts` when its stated reason stops being true, and
keep the layer table above and `references/layer-authoring.md` in step with the folders.
A layer is done only when `e2e` is green alone, with its neighbours, and via `--add`.

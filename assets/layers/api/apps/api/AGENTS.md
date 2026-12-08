# API (@__SCOPE__/api)

Elysia + Bun HTTP API. Routes live under `/api/v1`; the OpenAPI spec they produce is the source of the typed client in `packages/api-client`.

## Commands

```bash
bun run --filter @__SCOPE__/api dev            # watch mode, src/server.ts
bun run --filter @__SCOPE__/api test
bun run --filter @__SCOPE__/api openapi:dump   # write the spec snapshot the client is generated from
bun run --filter @__SCOPE__/api build          # one compiled binary at dist/api
```

## Layout

```
src/
  main.ts        # PRODUCTION entry: pre-boot steps (migrate, secrets), then dynamic import of ./server
  server.ts      # env check → createApp() → Bun.serve → graceful shutdown. Local dev runs this directly.
  app.ts         # createApp(): cors, openapi, the ONE onError, v1Module
  errors.ts      # ErrorCode union + ApiError subclasses
  lib/           # env, logger, response/request schemas, pagination, error rendering
  modules/v1/
    v1.module.ts # composition root: one .use() per feature module
    {feature}/
      {feature}.module.ts        # routes only: parse input → one service call → return DTO
      {feature}.schema.ts        # zod request bodies + typebox query/response schemas
      {feature}.module.test.ts   # drives createApp().handle(new Request(...))
      services/
        {feature}.service.ts     # use cases; turns a Result into a thrown ApiError
        {feature}.pure.ts        # decisions and mapping, no I/O
scripts/         # operator CLIs; logic split into *.pure.ts
```

## Rules

- **Routes translate HTTP and nothing else.** No business logic, no database calls, no try/catch.
- **Every route declares `response:` and `detail:`.** `response:` types the generated client and validates the payload at runtime — Elysia STRIPS fields the schema does not list, so a field missing from the schema silently disappears from the wire. `src/modules/route-contract.contract.test.ts` fails the build on a route without them.
- **Request bodies are zod, parsed in the handler**, and mirrored into OpenAPI with `jsonBody()`. A bad body is `400 { errors: [{ path, message }] }`. Use `z.strictObject` so an unknown key is refused, never silently dropped.
- **Success returns the raw DTO** — no `{ data }` wrapper. Lists use the one paginated envelope (`paginatedResponse` + `buildPage`).
- **Errors are thrown, and rendered in exactly one place.** A service throws an `ApiError` subclass; `onError` renders `{ error, message, ...details }`. A 5xx is opaque to the client and its cause is logged. Nothing else builds an error body.
- **Layers below return `Result`; this layer throws.** `if (!result.success) throw new InternalError(result.error)` — or the specific `ApiError` a known failure maps to. Match on an exported message constant, never on a string literal.
- **No `console`** (lint error). Use `createLogger(name)`; log ids, counts and codes — never a body, a token or a person's data.
- **Env is read through `getEnv()` / `requireEnv()` only**, lazily. A new variable goes in `src/lib/env.ts`, the root `.env.example`, and this app's `turbo.jsonc` `passThroughEnv`.
- **Nothing happens at import time**: no env read, no connection, no listener. `createApp()` is a function so a test builds a fresh app.
- **A function over the complexity limit gets a `{name}.pure.ts`**, not a suppression (see `lib/error-response.pure.ts`).

## Adding a feature module

1. `modules/v1/{feature}/services/{feature}.pure.ts` + test — the decisions, first.
2. `services/{feature}.service.ts` + test — spy on the layer below (`spyOn(store, "method")`).
3. `{feature}.schema.ts` — zod bodies, typebox queries and a response map covering every status the route can return.
4. `{feature}.module.ts` + test — register it in `v1.module.ts`.
5. `bun run openapi:dump` and regenerate the client; commit both generated files.

## Testing

`bun test`. Route tests call `createApp().handle(new Request(...))` — the real app, no server, no port. Fakes are `spyOn` on an exported instance, restored in `finally`/`afterEach`. Shared fakes live in non-`.test.ts` files (`test-helpers.ts`, `*.fixtures.ts`) so the runner does not collect them. A test that needs real infrastructure is `*.integration.test.ts` and skips itself when its env is absent.

## Not yet wired

- **Auth.** Guards are Elysia plugins that `.resolve()` the session and are `.as("scoped")`; a module opts in with `.use(requireRole("admin"))`. Take the allowed roles as a non-empty tuple so a guard cannot be created with none.
- **The spec route** (`/openapi`) is public. Gate it once auth exists.
- **Tracing.** Import the instrumentation first in `server.ts`, before any code it instruments.

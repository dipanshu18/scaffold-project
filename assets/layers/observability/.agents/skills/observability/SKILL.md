---
name: observability
description: Add or change OpenTelemetry tracing, logs and metrics in a Bun + Elysia API, a worker, or a TanStack Start SSR app, exported over OTLP to any backend (Dash0, Grafana, Honeycomb, SigNoz, Datadog, a collector). Use when instrumenting a service, adding a metric or span, wiring log shipping, debugging missing or duplicate spans/logs, or adding dashboards and alerts.
---

# Observability (OpenTelemetry on Bun)

One telemetry setup for every service: traces, logs and metrics leave over OTLP/HTTP to
whatever backend the project uses. The backend is configuration, not code. This skill
covers what to wire, in what order, and the Bun-specific traps that silently drop telemetry.

Concrete wiring: `references/bun-elysia.md` (API and worker), `references/web-ssr.md`
(TanStack Start server). Read the one you are changing before you edit.

## Shape

- **One package owns the SDK** (`packages/otel`). It holds the provider bootstrap, the
  resource identity, the log bridge and the metric/span helpers. Apps import it; they never
  construct an exporter themselves.
- **Each app starts the SDK first, with config it passes in.** Packages never read the
  environment, so `packages/otel` exports `startTelemetry(config)`.
  - Each app has a tiny `src/instrument.ts` that reads its validated env and calls it.
  - The entry point imports `./instrument` as **line 1**, before anything it should
    instrument loads. In `apps/api/src/server.ts` that is the `scaffold:server-preamble` slot.
- **Off by default.** No `OTEL_EXPORTER_OTLP_ENDPOINT` → no exporter, no timers, no network.
  `NODE_ENV=test` → always off. Local dev and `bun test` must not try `localhost:4318`, or
  they hang on exit or spam failed exports. The logger keeps writing to the console
  either way.
- **The logger stays the one console writer.** Ship logs by installing a sink with
  `setLogSink` from `@<scope>/logger`. The sink writes the console line *and* emits an OTel
  log record, so it is one call site with two outputs. Never `console.*` next to it.

## Resource identity

Every signal carries the same resource. Build it in a pure function
(`resource.pure.ts`, `resolveResourceIdentity(vars)`) that takes the variables the app
passes in, so it can be tested:

| Attribute | Source |
|---|---|
| `service.name` | per app, e.g. `api`, `worker`, `web` — never empty (fall back to `unknown_service`) |
| `service.namespace` | the project name |
| `service.version` | `APP_VERSION` → the platform's commit SHA → omitted |
| `service.instance.id` | the platform's replica id → a generated uuid |
| `deployment.environment.name` | `DEPLOYMENT_ENVIRONMENT` (the same variable safety gates read) |

Treat an **empty string as unset** for every variable. Deploy platforms render a
missing template value as `""`, and a `??` chain then ships `service.version=""` on every
deploy. Normalise `""` to `undefined` where the app validates env (a zod preprocess), and
again inside `resolveResourceIdentity`.

## Who creates which signal (Bun)

Auto-instrumentation bundles patch Node internals that Bun does not use:
`instrumentation-http` patches `node:http` (you serve with `Bun.serve`),
`instrumentation-undici` patches undici (Bun's `fetch` is native), and the `pg`
instrumentation patches `pg` (you use `bun:sql` or `postgres`). They load without
error and record nothing. So assign every signal an explicit owner:

| Signal | Owner |
|---|---|
| Inbound HTTP SERVER spans (API) | `@elysiajs/opentelemetry` — the only thing that can run the handler inside an active span |
| Inbound SERVER spans (SSR) | a `withServerSpan(handler)` wrapper that extracts `traceparent` |
| Outbound HTTP CLIENT spans | an `instrumentedFetch` wrapper that opens a CLIENT span and injects `traceparent` |
| DB metrics (and spans if wanted) | a `withDbMetrics(op, table, fn)` wrapper around the call |
| Queue/job spans | the queue library's OTel integration (e.g. `bullmq-otel`), passed the global tracer |
| Request rate, latency and error metrics | an Elysia plugin hooked on `onAfterResponse` |

Keep auto-instrumentation only for what it can still reach on Bun (ioredis, dns), and
disable the noisy ones (`fs`). It patches different targets, so it never double-counts.

## Conventions

- **Spans:** a successful span stays UNSET, never `OK`, so it cannot overwrite an `ERROR`
  set further in. Exactly **one** helper (`recordSpanError(span, error)`) sets ERROR status
  and records the exception.
  - Logging an error puts `exception.*` on the *log record* only.
  - If both the logger and the span helper record it, every handled 5xx shows two identical exception events.
- **Logs:**
  - Flatten the context object into top-level attributes, so the backend can filter on `orgId` or `jobId` directly. Keep a bare scalar under one `context` key.
  - A log emitted inside an active span is stamped with its `trace_id` automatically. That only works if the SERVER span exists.
- **Metrics:**
  - Use stable semantic-convention names (`http.server.request.duration`, `http.request.method`, `http.response.status_code`, `http.route`, `db.client.operation.duration`, `error.type`).
  - Label routes with the **route template** (`/v1/projects/:id`), never the raw path, which has unbounded cardinality.
  - `error.type` is an error *class* name, never a message.
  - Histograms declare explicit bucket boundaries suited to their unit.
- **Recorders never throw.** A telemetry helper that fails swallows the error. Analytics
  and telemetry must never break the request or the job they observe.
- **Product vocabulary lives in pure files.** Domain events (`order.placed`,
  `job.attempt`) and their attribute names live in `*.pure.ts` (no OTel import, unit-tested).
  The recorder fans one typed event out to a counter, a duration histogram, a log event
  and a span event.
- **Liveness and error rate as metrics:** export a constant `service.heartbeat` gauge (an
  alert fires when it *disappears*), and have `warn`/`error` logs increment a
  `log.records` counter by logger and severity, so error spikes can be alerted on with plain PromQL.
- **Flush on shutdown:** handle `SIGTERM`, `SIGINT` and `uncaughtException` by force-flushing
  the batch log processor and shutting the SDK down, or the last seconds before a crash are lost.
- **Sampling:** AlwaysOn in-process; decide sampling at the collector or backend.

## Dashboards and alerts as code

A metric that should wake someone needs an alert rule, not just an instrument.

- **Generate from TypeScript:** keep dashboards and check rules in `observability/<backend>/`,
  generated from TS builders, each asset with a **stable id**, so `apply` is idempotent.
- **CI guards against drift:** CI runs the generator in `--check` mode and fails on stale output.
- **Per-environment rendering:** render rules per environment (thresholds and notification
  channels differ), and never point a staging rule at the production pager.

## Checklist for a new service

1. `import "./instrument"` is the first line of the entry point, and `instrument.ts` passes config to `startTelemetry`.
2. `service.name` is set, and the resource is built through `resource.pure.ts`.
3. API: `opentelemetry()` is the **first** plugin inside `createApp()`, and the metrics and
   logging plugins are `.as("global")` (see `references/bun-elysia.md`).
4. Outbound calls use `instrumentedFetch`, DB calls use `withDbMetrics`, and the queue uses its OTel integration.
5. The log sink is installed at boot. There are no `console.*` calls.
6. `bun test` exits cleanly with no OTLP endpoint set.
7. Against a real backend:
   - One request shows a SERVER span with child CLIENT/DB spans.
   - The request's logs carry its `trace_id`.
   - The request-duration histogram has the route template as a label.

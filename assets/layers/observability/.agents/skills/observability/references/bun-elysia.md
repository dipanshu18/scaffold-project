# OpenTelemetry for the Elysia API and the worker (Bun)

## Boot

```ts
// apps/api/src/instrument.ts — the app reads env; the package only takes config
import { startTelemetry } from "@<scope>/otel/start";
import { getEnv } from "@/lib/env";

const env = getEnv();
startTelemetry({
	serviceName: "api",
	endpoint: env.OTEL_EXPORTER_OTLP_ENDPOINT, // undefined → off
	headers: env.OTEL_EXPORTER_OTLP_HEADERS,
	resource: { environment: env.DEPLOYMENT_ENVIRONMENT, version: env.APP_VERSION, instanceId: env.REPLICA_ID },
	enabled: env.NODE_ENV !== "test",
});
```

```ts
// apps/api/src/server.ts — line 1, in the scaffold:server-preamble slot
import "./instrument"; // SDK is up (or a no-op) before anything it instruments loads
import { createLogger, setLogLevel, setLogSink } from "@<scope>/logger";
import { otelLogSink } from "@<scope>/otel/log-sink";
// ...

setLogSink(otelLogSink); // console line + OTel log record, one call site
```

- `lib/env.ts` must not import anything instrumented. It's zod plus the environment,
  so `instrument.ts` can load it first.
- The worker's `index.ts` starts the same way with its own `instrument.ts`.
- Never import `instrument.ts` from a module that a test imports transitively. Tests
  construct the app (`createApp().handle(...)`) and should never boot an SDK.

## The SDK module (sketch)

```ts
// packages/otel/src/start.ts: reads NO environment; everything arrives in `config`
export function startTelemetry(config: TelemetryConfig): void {
if (config.enabled && config.endpoint !== undefined) {
	// NodeSDK with resource from resolveResourceIdentity(config),
	// OTLP/HTTP trace + log + metric exporters,
	// BatchLogRecordProcessor, PeriodicExportingMetricReader (~30s),
	// auto-instrumentations with fs disabled; register global logger + meter providers;
	// signal handlers that force-flush and shut down.
} else {
	// No exporters, no timers. Outside tests, register a tracer provider with an
	// AlwaysOff sampler so the global tracer slot is CLAIMED: otherwise
	// @elysiajs/opentelemetry sees no provider and starts its own NodeSDK pointed at
	// localhost:4318.
}
}
```

Exporter auth comes from `OTEL_EXPORTER_OTLP_HEADERS` (e.g. `Authorization=Bearer …`).
Keep that value in the secret store, never in a committed file.

## Inbound spans: `@elysiajs/opentelemetry`

```ts
// apps/api/src/app.ts
export function createApp() {
	return (
		new Elysia()
			.use(opentelemetry({ serviceName: "api" })) // FIRST — before cors, openapi, everything
			.use(httpMetrics("api", { skipPaths: ["/healthz"] }))
			.use(httpAccessLog("api", { skipPaths: ["/healthz"] }))
			.use(cors(/* … */))
			// …
	);
}
```

- **Register it inside `createApp()`, never at module scope.** It decides at
  construction time whether to start its own SDK, so it must see the one the preamble
  already started.
- **Register it first.** It uses Elysia's `.wrap()` to run the whole handler inside the
  SERVER span's context. That is what makes downstream spans children and puts
  `trace_id` on log records. Discrete lifecycle hooks (`onRequest` / `onAfterResponse`)
  cannot do this, so build your own plugins for metrics and logs, never for spans.

## Your metrics and access-log plugins

- **`.as("global")` is mandatory.** Elysia plugin hooks are local by default, so without it
  the hooks never fire for the consuming app's routes, and nothing errors.
- **Read the status from `ctx.response` first, then `set.status`.** A `.mount()`ed handler
  returns a raw `Response` and never sets `set.status`, so reading `set.status` alone
  reports 200 for every mounted 401 or 503.
- **Label with the matched route template** (`ctx.route`), not `ctx.path`.
- **`skipPaths` uses prefix matching, so never list `"/"`.** `"/"` is a prefix of every
  path and silently disables the plugin. This bug has shipped in production and lost
  every webhook's access log. Add a test asserting that a non-skipped path is recorded.
- Record `http.server.request.duration` (its count *is* the request rate) and an
  `http.server.error.count`. Log each request at info, warn or error by status class.

**Known gap: early-returning gates.** An `onRequest` hook that returns anything (a
`Response`, or a body plus `set.status`) short-circuits the lifecycle, so `onAfterResponse`
never runs. Rate-limit 429s and auth-gate 401/403s then get no access log and no error
metric. They *are* still traced, because `.wrap()` sits outside the short-circuit.

- **To close the gap:** make the gate `throw` an error that the one `onError` renders.
  Moving the plugins to `onAfterHandle` / `mapResponse` doesn't help; those are skipped too.
- **To keep it visible:** add a test so the gap stays documented and doesn't come as a surprise.

## Outbound HTTP: `instrumentedFetch`

```ts
export function instrumentedFetch(opts: { fetch?: typeof fetch; peer: string }): typeof fetch {
	// start a CLIENT span named `${method} ${peer}`; propagation.inject() a traceparent
	// into the request headers; record http.response.status_code; recordSpanError on
	// throw or 5xx; end the span. Inject the wrapped fetch into SDK clients that accept one.
}
```

On Bun this is the **only** source of outbound spans. Pass it to every third-party SDK
that accepts a `fetch` option (most modern ones do). That is also their test seam.

## DB

`withDbMetrics(op, table, fn)` times the call and records
`db.client.operation.duration`, a count, and an error count tagged with `error.type`.
It then re-throws, so a `Result`-returning service still decides what the failure means.
Wrap at the service boundary, not every query builder call.

## Queues and the worker

- **Spans:** use the queue library's OTel integration, so a job's span continues the trace
  of the request that enqueued it.
- **`jobAttempt` recorder:** record each attempt with outcome `completed`, `failed`, `retrying` or `deferred`.
  Delayed and waiting-for-children errors count as `deferred`, never as failures.
- **Queue-depth gauges:** sample queue size and oldest-wait from Redis inside an
  observable-gauge callback, so the sampling happens on export, not on a timer of its own.

# OpenTelemetry for the TanStack Start server (SSR)

The web app's server runtime is Vite/Nitro, not Elysia, so `@elysiajs/opentelemetry` does
not apply. The rules from `SKILL.md` still hold, with the differences below.

## Start it from the server entry, with `process.env`

The SSR bundle may run under Node (Nitro presets) as well as Bun, so the app's
`src/instrument.server.ts` reads `process.env` (not `Bun.env`) and passes the values to
`startTelemetry`. That's the same contract as the API; the package itself still reads
nothing.

- **Only the server entry imports it.** Keep it out of every module the client bundle can reach.
- **No `VITE_*` variables.** They get inlined into the client bundle.

## Inbound SERVER span: `withServerSpan`

```ts
// packages/otel/src/ssr.ts: imports only @opentelemetry/api, so it does NOT boot the SDK
export function withServerSpan(
	serviceName: string,
	handler: (request: Request) => Promise<Response>,
	options?: { attributes?: Record<string, string> },
): (request: Request) => Promise<Response> {
	// extract context from the request headers (traceparent); start a SERVER span
	// `${method} ${routeTemplateOrPath}` inside it; run the handler with that context
	// active; set http.response.status_code; recordSpanError on throw or 5xx; end.
}
```

Wrap the Start server handler once, in the server entry, after the SDK import.

- **Server functions and loaders:** these run inside the wrapper, so their outbound
  `instrumentedFetch` calls to the API become children.
- **Trace continuation:** `traceparent` propagates to the API, so one trace spans
  web SSR → API → DB → queue.

## Browser

Don't ship the OTel SDK to the browser for request tracing. It's heavy, and product
analytics belongs in its own tool (see the `posthog` layer). If you need browser-to-server
correlation, have the server render a `traceparent` meta tag and let the client send it
on its first API call.

## Export URL

Exporting from the SSR server goes to the same OTLP endpoint as the API.

- **Exporting from the browser:** proxy it through your own origin (`/otlp/v1/traces` → collector).
- **Never expose the ingest token** in a client-reachable env var (`VITE_*`). It's a secret.

# Integrations — typed external SDKs and AI workflows

Read this before calling any third-party API or model. Every external system gets its
own package, so the app code that uses it stays thin and the integration is testable
with no network.

## Contents

1. A typed external SDK package
2. Write gates
3. AI workflows

## 1. A typed external SDK package

```
packages/{vendor}-sdk/
  src/{vendor}.core.ts              # facade: builds ONE http client, hands it to every domain client
  src/http.client.ts                # timeouts, retries, error mapping, the gated write path
  src/types.ts                      # options + the error type
  src/clients/{domain}/
    {domain}.client.ts              # endpoint constants + methods
    {domain}.types.ts               # WIRE types (the vendor's casing) and DOMAIN types (ours)
    {domain}.mapper.ts              # pure wire → domain mapping, tested
  src/test-utils.ts                 # scripted fake fetch + fake sleep (not exported)
  src/write-gate.contract.test.ts
  AGENTS.md                         # options and where each comes from; error/retry model; the vendor's quirks
```

**Everything is injected.** The SDK never reads `process.env`:

```ts
export type VendorOptions = {
	accountId: string;
	apiKey: string;
	baseUrl?: string;
	timeoutMs?: number;
	maxRetries?: number;
	retryDelayMs?: number;
	writesEnabled?: boolean;
	logger?: VendorLogger;
	fetch?: (input: Request) => Promise<Response>;
	sleep?: (ms: number) => Promise<void>;
};

/** `status: 0` is a network error or timeout. `retryable` is decided once, here. */
export type VendorError = { status: number; message: string; retryable: boolean };
```

**It never throws.** Every method returns `AsyncResult<T, VendorError>`. Build the
error result by hand (`{ success: false, error }`) — the generic `err()` stringifies.

**The HTTP layer owns resilience:**

- a per-attempt `AbortSignal.timeout(timeoutMs)`;
- exponential backoff (`retryDelayMs * 2 ** (attempt - 1)`) for READS only, on network
  errors, 408, 429 and 5xx;
- **writes are never retried by the HTTP layer** — the caller (usually a queue job) owns
  retry, so a write that reached the vendor but lost its response is not sent twice
  blindly; give it an idempotency key or a recoverable marker instead;
- every failure mapped to one `VendorError`.

**Domain clients** map wire to domain in a pure mapper, so a vendor's PascalCase,
sentinel values and stringly-typed numbers stop at the package boundary.

**Tests** use a scripted fake `fetch` that replays responses (`json`, `text`,
`network-error`, `timeout`) and records every request; assert the request the SDK
built, not just the mapped result.

**Encode vendor quirks in the SDK, and list them in its AGENTS.md** — the search that
only matches national-format numbers, the field that must be sent even when empty,
the "success" response that carries `WasSuccessful: false`. That list is the most
valuable thing in the package.

## 2. Write gates

Outside production, the code path should run end to end — load, map, search, decide —
and only the wire **write** is suppressed. That way staging exercises the code you ship.

```ts
async change<IdKey extends string>(endpoint: string, body: Record<string, unknown>, idKey: IdKey) {
	if (!this.writesEnabled) {
		// A SKIP, not an error: an error would make a queue retry a write that is meant not to happen.
		this.logger.warn(`write skipped (writes disabled): ${endpoint}`);
		return ok({ [idKey]: "", skipped: true } as WriteResult<IdKey>);
	}
	return this.call(endpoint, body, { retry: false });
}
```

- **One gated method**, `change()`, that every write goes through. A contract test scans
  every `*.client.ts` and fails if a write endpoint is called any other way — so a write
  method added later is covered automatically.
- **The policy lives in the app**, not the SDK: the app's factory makes `writesEnabled`
  a REQUIRED boolean (`type CreateVendorOptions = VendorOptions & { writesEnabled: boolean }`),
  so a new call site is a compile error rather than a live write.
- **Resolve it fail-closed**: on in production, off everywhere else, with an explicit
  per-tenant override (`true`/`false`; unset inherits). Evaluate it at the point of the
  write, not at enqueue, so a job queued across a config change is still correct.
- **A skipped write returns no id.** A caller that persists ids checks for it — a fake id
  stored locally is sticky and wrong.
- **Reads are never gated.**

## 3. AI workflows

```
packages/ai-workflows/
  src/env.ts                        # package-own lazy env (parse on first use; parseAiEnv(source) for tests)
  src/telemetry.ts                  # WORKFLOW_IDS as const; aiTelemetry(id); gateway labels
  src/telemetry.contract.test.ts    # every model call carries telemetry + labels
  src/tools/                        # the shared, read-only tool layer
  src/workflows/{name}/
    {name}.workflow.ts              # run{Name}(input, deps = {}): AsyncResult<Result>
    {name}.types.ts                 # input, result, and the Deps seam (every field optional)
    {name}.prompt.ts                # prompt layers, as code
    {name}.schema.ts                # strict zod output schema
    {name}.validate.ts              # fail-closed post-check of the output
    {name}.workflow.test.ts         # fakes for every dep — never a real model call
    AGENTS.md                       # contract: inputs, outputs, failure semantics, prompt layers
```

**The DI seam.** The model call is a dep with a production default, so tests and evals
swap it:

```ts
export type RunModel = (args: { instructions: string[]; prompt: string }) => AsyncResult<{ text: string; truncated: boolean }>;
export type SummaryDeps = { runModel?: RunModel };

export async function runSummary(input: SummaryInput, deps: SummaryDeps = {}): AsyncResult<Summary> {
	const runModel = deps.runModel ?? defaultRunModel;
	const output = await runModel({ instructions: buildInstructions(input), prompt: buildPrompt(input) });
	if (!output.success) return output;
	if (output.data.truncated) return { success: false, error: "Model output was truncated" };
	return validateSummary(output.data.text); // fail closed
}
```

**Rules:**

- **Structured output is a strict zod schema** (`z.strictObject`); the model returns only
  what the schema allows, and application code — not the model — merges it into state.
- **Fail closed.** Truncated, empty, schema-invalid or post-check-failing output is an
  error result, never a partial write. A post-check (`{name}.validate.ts`) enforces the
  things a prompt can only ask for: no invented facts, no forbidden claims.
- **Tools are read-only, and authority is invisible to the model.** Tenant and user come
  from a context object passed to the tool executor, never from a tool parameter the model
  fills in — a test bans tenant-id-shaped parameters. Access denials collapse to
  `not_found`, so the model cannot probe for what exists.
- **Every call is traced and attributed**: a workflow id, telemetry config and gateway
  labels on every `generateText`/`generateObject`/`stream*`, enforced by a contract test.
- **The model SDK is imported dynamically** inside the default runner, so importing a
  workflow costs nothing in tests and in processes that never call it.
- **Model ids and limits are code constants**, not env vars.
- **Evals live in their own package** (dataset + scorers), run on demand and never in CI's
  required checks: they are non-deterministic and billed. Keep workflows importable from
  Node (no Bun-only imports on their static import graph) if the eval runner needs it.

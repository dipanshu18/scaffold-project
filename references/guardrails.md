# Guardrails — making the wrong thing fail the build

Read this before writing any rule into an AGENTS.md. A rule that only lives in prose
is followed until the first time it is inconvenient; a rule the build enforces is
followed forever. For every convention, pick the strongest mechanism that can hold it.

## Contents

1. The ladder: type → lint → contract test → doc
2. Type-level tricks
3. Contract tests
4. Lint configuration that actually blocks
5. Fail-closed defaults
6. Catalogue of contract tests worth stealing

## 1. The ladder

| Strength | Mechanism | Use when |
|---|---|---|
| strongest | **Type system** | the rule can be expressed as a type: exhaustiveness, required decisions, impossible states |
| | **Lint rule** | the rule is syntactic and Biome has it (`noExplicitAny`, `noConsole`, complexity) |
| | **Contract test** | the rule is about the *shape of the repo*: who may import what, every X has a Y, two lists agree |
| weakest | **AGENTS.md prose** | judgement calls the machine cannot check — and say *why*, so the reader can judge |

## 2. Type-level tricks

**Exhaustive tables.** Anything keyed by a union is a `Record<Union, …>`. Adding a
member is then a compile error at every table until each one handles it.

```ts
export const NOTE_STATUSES = ["ACTIVE", "ARCHIVED", "DELETED"] as const;
export type NoteStatus = (typeof NOTE_STATUSES)[number];

export const NOTE_STATUS_LABELS = {
	ACTIVE: "Active",
	ARCHIVED: "Archived",
	DELETED: "Deleted",
} as const satisfies Record<NoteStatus, string>;
```

Prefer `as const satisfies Record<…>` over an annotation: it checks completeness and
keeps the literal types. An array cannot be checked for completeness — when you need
a *set* of union members, declare it as `{ member: true, … } satisfies Record<Union, true>`
and derive the array with `Object.keys`.

**Exhaustive switches.** End every switch over a union with a `never` assignment so a
new member fails here too:

```ts
function assertNever(value: never): never {
	throw new Error(`Unhandled case: ${JSON.stringify(value)}`);
}
switch (event.type) {
	case "sent": …; case "failed": …;
	default: return assertNever(event);
}
```

**Discriminated unions instead of booleans and optionals.** `{ kind: "open" } |
{ kind: "restricted"; allowedDomains: string[] }` cannot represent "restricted with no
domains"; `{ restricted: boolean; allowedDomains?: string[] }` can. Results, decisions,
reads that can be "absent" vs "locked" vs "present" — all unions.

**Required parameters that force a decision.** When forgetting an argument would be a
silent bug, make it required even if a default seems convenient:

- a write gate (`writesEnabled: boolean`) required at the app's factory even though the
  SDK defaults it — a new call site cannot forget to decide;
- a visibility mode (`hidden: "hide" | "show"`) required on every list/count read;
- a guard taking a non-empty tuple, `(...roles: [Role, ...Role[]])`, so it can never be
  created allowing nothing;
- `requireEnv(key)` returning `NonNullable<…>` so an optional integration is asserted at
  the exact call site that needs it.

**Types derived from the source of truth, never restated.** API types come from the
generated `paths[...]`; DB row types from `$inferSelect`; zod types from `z.infer`;
union types from `as const` tuples. Restating a type is how two halves drift.

**Narrow write types.** A service takes a hand-written input type, never a whole
`$inferInsert`; an org-level update type `Omit`s a field only an admin may set.

**Two schemas that must agree get a type-level equality check:**

```ts
type Matches = (typeof typeboxUnion)["static"] extends (typeof ZOD_VALUES)[number] ? true : never;
const _matches: Matches = true;
void _matches;
```

## 3. Contract tests

A contract test asserts a property of the repository, not of a function. It is the
right tool when the risk is **a call site that does not exist yet** — the next route
without a response schema, the next file that reads a header directly.

Name: `{rule}.contract.test.ts`, colocated with the thing it protects. Every one has:

1. **A docblock saying why it scans the source** rather than testing behaviour.
2. **An anti-vacuity assertion** — "finds at least N files it is meant to guard". Without
   it, a renamed folder or suffix turns the scan into a permanent green no-op.
3. **Comment stripping**, so prose describing the rule does not satisfy it:
   `source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "")`.
4. **An explicit `EXEMPT` list with a reason per entry**, instead of a looser regex.
5. **Offenders collected, then asserted once**: `expect(offenders, "what to do instead").toEqual([])`
   — the failure lists every violation and says how to fix it.

```ts
/**
 * Only lib/client-ip.ts reads proxy headers. Every rate limiter keys on clientIpKey(),
 * which knows how many trusted proxies sit in front of us; a direct read of
 * X-Forwarded-For is spoofable. The risk is a limiter that does not exist yet.
 */
import { describe, expect, test } from "bun:test";

const PROXY_HEADER = /x-forwarded-for|x-real-ip/i;
const EXEMPT = new Set(["lib/client-ip.ts"]);

async function sources() {
	const files: { path: string; source: string }[] = [];
	for await (const path of new Bun.Glob("**/*.ts").scan({ cwd: `${import.meta.dir}/..` })) {
		if (path.endsWith(".test.ts")) continue;
		files.push({ path, source: await Bun.file(`${import.meta.dir}/../${path}`).text() });
	}
	return files;
}

describe("client IP contract", () => {
	test("finds the helper it protects", async () => {
		expect((await sources()).some(({ path }) => EXEMPT.has(path))).toBe(true);
	});

	test("nothing else reads a proxy header", async () => {
		const offenders = (await sources())
			.filter(({ path, source }) => !EXEMPT.has(path) && PROXY_HEADER.test(source))
			.map(({ path }) => path);
		expect(offenders, "use clientIpKey() from lib/client-ip.ts").toEqual([]);
	});
});
```

For rules about *structure* rather than text (what runs at module scope, what a
function returns), parse with the TypeScript compiler API instead of a regex. For
config files, parse them (`Bun.YAML.parse`, `JSON.parse`, zod) rather than grepping.

## 4. Lint configuration that actually blocks

- **Warnings must fail.** `biome check` exits 0 on warnings. Every catch point passes
  `--error-on-warnings`: each package's `check` script, both passes of the pre-commit
  hook, the pre-push hook, CI. `scripts/lint-gates.contract.test.ts` (in the foundation)
  fails the build if any of them loses the flag.
- **A whole-repo gate** (`biome ci --error-on-warnings .`) runs on pre-push and in CI.
  Per-package `check` scripts only see each package's `src/`, and `--no-verify` skips
  the commit hook entirely.
- **Rules are errors or off — never warnings.** The foundation sets `noExplicitAny`,
  `useExhaustiveDependencies`, `noExcessiveCognitiveComplexity` and the style rules to `error`.
- **The complexity limit is the extraction trigger.** A function over 15 gets a tested
  `{name}.pure.ts` sibling, never a suppression. This one rule is what keeps decision
  logic testable across the whole codebase.
- **Server apps set `noConsole: error`.** Logging goes through the structured logger,
  which is the one module allowed to touch the console.
- **Suppressions state why.** `// biome-ignore lint/<group>/<rule>: <reason>`, on the line.
- **Vendored code is exempted by a scoped `overrides` block** in its own package's
  `biome.jsonc` — never edited to satisfy the linter, never exempted repo-wide.
- **Pin the toolchain.** Biome exact in the catalog; Bun exact in `packageManager`, with
  CI's setup action and a pre-push check held equal to it by a contract test.

## 5. Fail-closed defaults

- "Is this production?" reads `DEPLOYMENT_ENVIRONMENT === "production"` — exactly — never
  `NODE_ENV`. Anything unrecognised is *not* production.
- A safety switch defaults to the safe side in every non-production environment, and
  can be pinned per tenant with an explicit `true`/`false` (tri-state: unset inherits).
- A gated external write is a **skip**, not an error (an error would make a queue retry a
  write that is meant not to happen) — and a skipped write returns no id, so callers
  that persist ids must check.
- Destructive local scripts (`reset`, seeds) refuse a deployed environment or a
  non-local host.
- Optional integrations parse to `null` at boot; required ones throw at boot, so a bad
  deploy fails its health check instead of its first request.

## 6. Catalogue of contract tests worth stealing

| Contract | What it prevents |
|---|---|
| Every route declares `response:` + `detail:` | an untyped client, fields silently stripped (shipped in the `api` layer) |
| `*.pure.ts` imports only pure files + allow-list | the DB driver leaking into a browser bundle (shipped in the `db` layer) |
| Lint gates fail on warnings; toolchain pins agree | warnings landing green; local ≠ CI (shipped in the foundation) |
| Only `lib/x.ts` may call the raw provider client | a new code path bypassing a gate (`withProvisioned…(…)`) |
| Only one file reads proxy headers | spoofable rate limiting |
| Every SDK write goes through the one gated `change()` | a new write method skipping the write gate |
| Every model call carries telemetry + gateway labels | an untraced, unattributed LLM call |
| Every table importing `X` is classified in an allow-map with a reason | a new reader ignoring a mute/visibility filter |
| Observer processes never import writer services | a monitoring job mutating what it observes |
| Every env var an app validates is in `.env.example` and turbo `passThroughEnv` | a variable that silently never reaches the process |
| Every static route segment is a reserved slug | a user-created slug shadowed by a page |
| Every mobile route uses the screen wrapper; no tests under `app/` | inconsistent layout; tests bundled as routes |
| Every persisted storage namespace is classified (wiped on sign-out / user / device) | data surviving sign-out |
| Both platforms' deep-link tables are equal and resolve to routes | a widget opening a dead link |
| Seeds use only valid enum pairs and pin safety switches off | a seed creating a state production code never expects |

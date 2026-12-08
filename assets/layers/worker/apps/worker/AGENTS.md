# Worker (@__SCOPE__/worker)

The internal-only service that processes every BullMQ job and owns the schedules. It
has no public domain: the only port it opens is a health probe. Producers import
`@__SCOPE__/jobs`; nothing outside this app imports anything from here.

## Commands

```bash
bun run --filter @__SCOPE__/worker dev      # watch mode; a no-op without REDIS_URL
bun run --filter @__SCOPE__/worker test
bun run --filter @__SCOPE__/worker build    # one compiled binary at dist/worker
bun run dev:services                        # Redis, from the repo root
```

The health probe answers on `PORT` (default `__WORKER_PORT__`):
`curl http://localhost:__WORKER_PORT__/health`.

## Layout

```
src/
  main.ts                 # entry: env → startWorkers() → health server → signal handlers
  server.ts               # Bun.serve for /health only; drain timeout
  app.ts                  # pure (request, status) → Response
  lib/env.ts              # zod-validated env; lazy; REDIS_URL required when deployed
  lib/job-error.ts        # resultError(step, result): the step AND the hidden cause
  processors/{queue}.ts   # process<Name>(job, deps = defaultDeps())
  workers/registry.ts     # WORKER_DEFS: one entry per queue, concurrency justified
  workers/scheduler.ts    # named cadences, idempotent upsertJobScheduler
  workers/index.ts        # startWorkers() / stopWorkers()
```

## Adding a queue

1. Declare it in `packages/jobs` (`QUEUE`, the payload, one enqueue helper).
2. Add `src/processors/{queue}.ts` + its test: success, every failure step (assert the
   thrown message names the step), and the skipped paths.
3. Add a `WORKER_DEFS` entry with a one-line comment saying why that concurrency and
   limiter. `registry.test.ts` fails until every declared queue has exactly one worker.
4. If it repeats, add a named cadence and an `upsertReportSweep`-style dep to
   `scheduler.ts`, then extend its test.

## Rules — and why

- **Dependencies are injected through `deps` with a default.** A test passes fakes and
  production passes nothing; the default wires the real services. Never reach for a
  module-level service inside the processor, or the test needs Redis and a database.
- **Throw to retry; return a small summary to succeed.** `throw resultError("load
  invoice", result)` names the step and carries the hidden cause — a failed job whose
  message is "Something went wrong" is undebuggable. A deliberately skipped action
  RETURNS `{ status: "skipped", reason }`; it is not an error.
- **A failure that can never succeed is `UnrecoverableError`.** A provider refusal or a
  validation error must stop BullMQ retrying; the message carries the provider's
  reason. Retrying a malformed payload five times only delays the alert.
- **Every processor is idempotent.** Retries, dedup races and replays all re-run work:
  write with upserts, conditional updates, or a unique key the second attempt hits.
- **Log ids, counts and codes only.** Never `job.data`: it is the record you were
  careful not to put in the payload. `biome` makes `console` an error; use
  `createLogger`.
- **Concurrency is a correctness decision, pinned by a test.** A sweep that must not
  overlap is 1; a queue hitting a rate-limited API carries a `limiter`. Do not tune it
  without changing the comment and the test together.
- **The registry wrapper is load-bearing.** BullMQ calls a processor as `(job, token)`;
  `toBullMqProcessor` drops the token so it cannot land in the `deps` parameter and
  replace the real collaborators with a string.
- **Schedules are named and idempotent.** `upsertJobScheduler` updates the one schedule
  on every boot instead of stacking copies; offsets (`:15`) keep colliding cadences
  from serializing on one Redis connection.
- **Nothing happens at import time.** The worker boots by a function call, so a unit
  test can import any module without Redis; a deploy without `REDIS_URL` is refused by
  `lib/env.ts` (while local dev and tests run with no workers at all).

## Testing

`bun test`, no Redis and no database. Processor tests call `processX(fakeJob, fakeDeps)`
with `{ id, data, attemptsMade: 0 } as unknown as Job<P>`. Registry and scheduler tests
use the exported fake seams. The real BullMQ wiring is proven by
`packages/jobs/src/report-sweep.integration.test.ts` against real Redis.

## Not wired

- **Database services in the default processor deps.** `defaultDeps()` is deliberately
  inert (an empty tenant list) so the layer installs without the db layer. Replace it
  with the real services when the project has data — the processor only depends on
  `ReportSweepDeps`.
- **Secrets and migrations at boot.** Both belong in `main.ts` before the dynamic
  import if a later layer needs them; the db layer documents migrations as the
  backend's pre-deploy step.
- **Metrics/dashboard.** Queue metrics are available from BullMQ (`Queue.getMetrics`);
  expose them behind the admin surface rather than on this health port.

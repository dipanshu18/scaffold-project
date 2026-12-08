# Background jobs

Two workspaces, one rule: **the API enqueues, the worker processes.**

```
packages/jobs/       # the CONTRACT producers import
  connection.ts      # one lazy ioredis client (queue profile) from @scope/redis
  queues.ts          # QUEUE, DEFAULT_RETRY, defineQueue(), closeQueues()
  report-sweep.ts    # an example queue: payload + the ONE enqueue helper
apps/worker/         # the SERVICE that processes (internal-only, no public domain)
  processors/        # process<Name>(job, deps = defaultDeps())
  workers/registry.ts   # one entry per queue; concurrency justified in-line
  workers/scheduler.ts  # repeatable jobs, registered idempotently
  workers/index.ts      # startWorkers() / stopWorkers()
```

A producer imports a queue file from `packages/jobs` and calls its enqueue helper.
Importing anything from `apps/worker` would put a BullMQ `Worker` — and its blocking
Redis connection — inside the API process, where it would consume its own jobs.

## Retries, ids and deduplication

- **Payloads carry ids, not records.** The processor re-reads current state, so a job
  that runs late acts on the truth instead of a stale snapshot.
- **Ids join with `-`, never `:`** (BullMQ reserves `:` in Redis keys), and every
  component is URI-encoded (`jobId()`), so a namespaced id cannot split a key.
- **`deduplication` for repeatable triggers; a deterministic `jobId` means "once, ever".**
  `Queue.add` with an existing id is a silent no-op even when the earlier job finished,
  so a repair enqueue would report success and queue nothing. `keepLastIfActive` keeps
  one trailing catch-up while a job is running.
- **Retry policy lives with the queue** (`DEFAULT_RETRY`), not at the call site.
- **Processors are idempotent.** Write with upserts or conditional updates; retries and
  replays re-run the work.
- **A permanent failure is `UnrecoverableError`** (provider refusal, validation error)
  so BullMQ stops retrying; a deliberate skip completes successfully.

## Startup and shutdown

`startWorkers()` is a no-op without `REDIS_URL` — local dev and unit tests run with no
Redis, and a deployed worker without it is refused by `lib/env.ts` at boot. It creates
one `Worker` per registry entry on the shared connection, attaches a `failed` listener
that logs ids only and fires `onFinalFailure` once retries are exhausted, then registers
the schedules.

On SIGTERM/SIGINT, `main.ts` stops the health server, awaits `worker.close()` for every
worker (which drains in-flight jobs), then closes the queues and the shared Redis
client. The whole drain is bounded by `SHUTDOWN_DRAIN_TIMEOUT_MS`.

## Adding a queue

1. `packages/jobs/src/{queue}.ts` — payload type, handle, one enqueue helper that bakes
   in the dedup/retry policy; add the subpath to `package.json`.
2. `apps/worker/src/processors/{queue}.ts` — injectable deps, `resultError` per step,
   a small summary; plus tests for success, each failure step and each skip.
3. `apps/worker/src/workers/registry.ts` — one entry, with a comment justifying its
   concurrency/limiter. `registry.test.ts` pins it.
4. A cadence in `scheduler.ts` only if it repeats; keep it a named, commented constant.

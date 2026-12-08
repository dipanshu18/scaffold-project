# Queues (@__SCOPE__/jobs)

The queue CONTRACT every producer imports: queue names, payload types and the one
enqueue helper per queue. This package never processes a job — `apps/worker` owns the
processors, the registry and the schedules. A producer that imported from the worker
would drag BullMQ workers (and their Redis blocking connections) into an API build.

## Commands

```bash
bun run --filter @__SCOPE__/jobs test              # unit tests, no Redis
bun run --filter @__SCOPE__/jobs typecheck
bun run test:integration                           # repo root: real Redis, needs `bun run dev:services`
```

The integration suite is skipped unless `RUN_INTEGRATION=1` and `REDIS_URL` are set.
The Redis layer's CI job runs every `test:integration` script against a real Redis.

## Layout

```
src/
  connection.ts                      # getJobsConnection() / hasJobsConnection() / closeJobsConnection()
  queues.ts                          # QUEUE, QueueName, DEFAULT_RETRY, defineQueue(), closeQueues()
  job-id.pure.ts                     # jobId(): URI-encode components, join with `-`
  report-sweep.ts                    # EXAMPLE queue: payload + enqueueReportSweep()
  queue-contract.contract.test.ts    # no Queue/Worker at module scope
  report-sweep.integration.test.ts   # a real worker processes a real job
```

## Usage

A producer imports the queue file, never BullMQ:

```ts
import { enqueueReportSweep } from "@__SCOPE__/jobs/report-sweep";

await enqueueReportSweep({ tenantId }); // fire-and-forget at the call site if the request must not wait
```

At shutdown, close what this process built (the API does this in `server.ts`):

```ts
import { closeQueues } from "@__SCOPE__/jobs/queues";
import { closeJobsConnection } from "@__SCOPE__/jobs/connection";

await closeQueues();
await closeJobsConnection();
```

## Adding a queue

1. Add the name to `QUEUE` in `src/queues.ts`.
2. Create `src/{queue}.ts` with the payload type, the handle and ONE enqueue helper that
   bakes in the retry / dedup policy. Export the subpath from `package.json`.
3. Add a processor and a `WORKER_DEFS` entry in `apps/worker`, plus a schedule if it
   repeats. `registry.test.ts` there fails until every queue has exactly one worker.

## Rules — and why

- **Payloads carry ids, not records.** The processor re-reads current state, so a job
  that runs minutes late acts on the truth, not on a snapshot. A serialized record also
  goes stale in a way nobody notices until a customer is charged twice.
- **The job-id delimiter is `-`, never `:`.** BullMQ reserves `:` in its Redis keys.
  `jobId()` URI-encodes every component (`tenant:1` → `tenant%3A1`) before joining, so a
  namespaced id cannot split into different key segments.
- **`deduplication`, not a deterministic `jobId`, for repeatable triggers.**
  `Queue.add` with an existing id is a silent no-op even when that job completed or
  failed, so a later repair enqueue would report success while queueing nothing.
  `keepLastIfActive: true` keeps ONE trailing catch-up while a job is running.
- **Retry policy lives with the queue** (`DEFAULT_RETRY`), so no call site can ship a
  different number of attempts. A queue overrides `attempts`, not the whole object.
- **Nothing is constructed at import time.** `new Queue()` dials Redis immediately and
  the queue profile retries forever, which keeps any process that merely imports this
  package alive. `defineQueue` builds on first access; `queue-contract.contract.test.ts`
  scans the source and fails the build if a queue moves to module scope or a `Worker`
  appears here.
- **Without `REDIS_URL`, enqueue throws.** A producer that silently dropped a job would
  lose work with a green request; the caller decides whether that is fatal or whether
  to skip the enqueue entirely (`hasJobsConnection()`).
- **Processors are idempotent, and that is a contract on this package too.** Retries,
  dedup races and replays re-run work, so every downstream write must be an upsert, a
  conditional update, or a unique key the second attempt hits.

## Testing

- Unit tests set a fake queue handle (`handle.queue = fake`) and assert the job name,
  payload and options — the dedup id and retry policy ARE the contract.
- The integration suite (`*.integration.test.ts`) owns real Redis: it obliterates the
  queue, runs a real `Worker`, and waits for the `completed` event. It is skipped
  without `RUN_INTEGRATION=1`.

## Not wired

- **Queue metrics / a Bull dashboard.** Add `@bull-board/*` as its own app or behind an
  admin route; this package stays dependency-light so producers can import it.
- **Flows (parent/child fan-out).** Use `FlowProducer` in the worker when a sweep must
  fan out per tenant; keep the parent's payload to ids for the same reason as above.
- **A shared retry policy per queue family.** Add a named policy beside `DEFAULT_RETRY`
  when a second queue needs different behaviour; do not duplicate literal options.

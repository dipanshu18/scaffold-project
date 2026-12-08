# Background jobs — BullMQ worker

Read this when the project needs queues, retries, fan-out or schedules. The shipped
templates are `assets/layers/jobs` (the queue contract producers import) and
`assets/layers/worker` (the internal service that processes); this document is the
design behind them, and the place to look when a project goes further than they do.

Two workspaces:

```
packages/jobs/            # the queue CONTRACT: names, payload types, enqueue helpers. Imported by producers.
  src/connection.ts       # lazy Redis connection
  src/queues.ts           # QUEUE names, DEFAULT_RETRY, defineQueue(), closeQueues()
  src/{domain}.ts         # one file per queue: payload type + handle + enqueue helper
apps/worker/              # internal-only service: every processor + the scheduler. Not public.
  src/main.ts server.ts app.ts   # same split as apps/api; app.ts serves /health only
  src/processors/{queue}.ts      # process<Name>(job, deps = defaultDeps())
  src/workers/registry.ts        # WORKER_DEFS: one entry per queue, concurrency justified
  src/workers/scheduler.ts       # repeatable jobs, registered idempotently
  src/workers/index.ts           # startWorkers() / stopWorkers()
```

The API enqueues; the worker processes. A producer never imports from `apps/worker`.

## Contents

1. Declaring a queue
2. Job ids, deduplication and retries
3. Processors
4. Registry, startup and shutdown
5. Scheduler
6. Testing

## 1. Declaring a queue

`defineQueue` must not connect. `new Queue()` connects immediately and retries forever,
so a module that constructs queues at import time keeps any process that merely
*imports* it alive — including a frontend build that reaches the package transitively.

```ts
// packages/jobs/src/queues.ts
import { type Job, type JobsOptions, Queue } from "bullmq";
import { getJobsConnection, hasJobsConnection } from "./connection";

export const QUEUE = {
	invoiceSend: "invoice-send",
	reportSweep: "report-sweep",
} as const;
export type QueueName = (typeof QUEUE)[keyof typeof QUEUE];

export const DEFAULT_RETRY: JobsOptions = {
	attempts: 5,
	backoff: { type: "exponential", delay: 3000 },
	removeOnComplete: 1000,
	removeOnFail: 5000,
};

export type QueueHandle<TPayload> = {
	name: QueueName;
	/** Constructed on FIRST ACCESS; null without Redis. Writable as a test seam. */
	queue: Queue<TPayload> | null;
	enqueue(jobName: string, payload: TPayload, opts?: JobsOptions): Promise<Job<TPayload>>;
};

const live: Queue[] = [];

export function defineQueue<TPayload>(name: QueueName): QueueHandle<TPayload> {
	let queue: Queue<TPayload> | null = null;
	const handle: QueueHandle<TPayload> = {
		name,
		get queue() {
			if (queue || !hasJobsConnection()) return queue;
			queue = new Queue<TPayload>(name, { connection: getJobsConnection() });
			live.push(queue as Queue);
			return queue;
		},
		set queue(next) {
			queue = next;
		},
		async enqueue(jobName, payload, opts = DEFAULT_RETRY) {
			const target = handle.queue;
			if (!target) throw new Error(`${name} queue unavailable: REDIS_URL is not set`);
			return (target as Queue).add(jobName, payload as never, opts) as Promise<Job<TPayload>>;
		},
	};
	return handle;
}

/** Closes only the queues actually constructed — reading every handle would construct them. */
export async function closeQueues(): Promise<void> {
	const open = live.splice(0, live.length);
	await Promise.all(open.map((queue) => queue.close()));
}
```

The shipped template pins the slice of `Queue` it uses as a `PayloadQueue<TPayload>`
interface and casts once inside the getter: BullMQ types `Queue.add` through a
conditional type over the queue's payload, which TypeScript cannot resolve while that
payload is still generic. Keep the cast at that seam rather than loosening the payload
type at every call site.

One file per queue: the payload type, the handle, and the ONE enqueue helper callers
use, which bakes in the job id / dedup / retry policy so no call site can get it wrong.

```ts
// packages/jobs/src/invoice.ts
export type InvoiceSendPayload = { invoiceId: string; workspaceId: string };
export const invoiceSendQueue = defineQueue<InvoiceSendPayload>(QUEUE.invoiceSend);

export function enqueueInvoiceSend(payload: InvoiceSendPayload) {
	return invoiceSendQueue.enqueue("send", payload, {
		...DEFAULT_RETRY,
		deduplication: { id: `invoice-send-${payload.invoiceId}`, keepLastIfActive: true },
	});
}
```

Payloads carry **ids**, never whole records: the processor re-reads current state, so a
job that runs late acts on the truth, not a snapshot.

## 2. Job ids, deduplication and retries

- **Delimiter is `-`, never `:`** — BullMQ reserves `:` in keys. If an id component can
  contain `:`, URI-encode it in the job id (and keep the raw value in the payload).
- **A deterministic `jobId` means "this runs once, ever".** `Queue.add` with an existing
  id is a silent no-op even when that job is completed or failed — so a later "repair"
  enqueue queues nothing while reporting success. For repairable work, either use
  `deduplication` or remove a terminal job holding the id before re-adding.
- **Prefer `deduplication: { id }` without a TTL** for "collapse while pending". A TTL'd
  key outlives the job. Add `keepLastIfActive: true` when a newer event must not be
  dropped while one is running (one in flight + one trailing catch-up).
- **Retry policy lives with the queue** (`...DEFAULT_RETRY`, override `attempts` per
  queue), not at call sites.
- **Every processor is idempotent.** Retries, dedup races and replays all re-run work.
  Write with upserts, conditional updates, or a unique key the second attempt hits.
- **A failure that will never succeed is `UnrecoverableError`** (a provider refusal, a
  validation error) so BullMQ stops retrying; the message carries the provider's reason.
- **A deliberately skipped action completes the job** — it is not an error.

## 3. Processors

Dependencies are injected through a `deps` parameter with a default, so a test passes
fakes and production passes nothing. The processor **throws** to retry; it returns a
small summary for the dashboard.

```ts
// apps/worker/src/processors/invoice-send.ts
export type InvoiceSendDeps = {
	loadInvoice(workspaceId: string, id: string): ReturnType<typeof invoiceService.getById>;
	send(invoice: Invoice): AsyncResult<{ messageId: string }>;
};

const defaultDeps = (): InvoiceSendDeps => ({
	loadInvoice: (workspaceId, id) => invoiceService.getById(workspaceId, id),
	send: (invoice) => mailer.sendInvoice(invoice),
});

const log = createLogger("invoice-send");

export async function processInvoiceSend(job: Job<InvoiceSendPayload>, deps: InvoiceSendDeps = defaultDeps()) {
	const loaded = await deps.loadInvoice(job.data.workspaceId, job.data.invoiceId);
	if (!loaded.success) throw resultError("load invoice", loaded);
	if (!loaded.data) return { status: "skipped", reason: "gone" } as const; // deleted meanwhile: nothing to do

	const sent = await deps.send(loaded.data);
	if (!sent.success) throw resultError("send invoice", sent);
	log.info("invoice sent", { invoiceId: job.data.invoiceId, attempt: job.attemptsMade + 1 });
	return { status: "sent", messageId: sent.data.messageId } as const;
}
```

```ts
// apps/worker/src/lib/job-error.ts — the failure reason names the step AND the hidden cause.
export function resultError(step: string, result: { error: string; detail?: string }): Error {
	return new Error(result.detail ? `${step}: ${result.error} [${result.detail}]` : `${step}: ${result.error}`);
}
```

Never `throw new Error(result.error)`: "Something went wrong" in a failed job is useless.
Log ids and counts only — job payloads and failure listeners never log the payload.

## 4. Registry, startup and shutdown

```ts
// apps/worker/src/workers/registry.ts
export type WorkerDef = {
	name: QueueName;
	concurrency: number;
	limiter?: { max: number; duration: number };
	processor: (job: Job) => Promise<unknown>;
	onFinalFailure?: (job: Job) => Promise<void>;
};

export const WORKER_DEFS: WorkerDef[] = [
	// External API with a per-account rate limit → 5/s.
	{ name: QUEUE.invoiceSend, concurrency: 5, limiter: { max: 5, duration: 1000 }, processor: processInvoiceSend },
	// A sweep must never overlap itself → 1.
	{ name: QUEUE.reportSweep, concurrency: 1, processor: processReportSweep },
];

/**
 * BullMQ calls processors as (job, token). Passing ours directly would hand the token
 * to the `deps` parameter and silently replace the defaults — wrap them.
 */
export function toBullMqProcessor(def: WorkerDef) {
	return (job: Job) => def.processor(job);
}
```

Every entry carries a one-line comment justifying its concurrency, and a registry test
pins the values — concurrency is a cost and correctness decision, not a tuning knob.

`startWorkers()` is a no-op without `REDIS_URL` (dev and tests boot without Redis). It
creates one `Worker` per def, attaches `failed` listeners that log ids only and call
`onFinalFailure` once retries are exhausted, then registers the schedules.
`stopWorkers()` awaits `worker.close()` for every worker (which drains in-flight jobs),
then closes queues and the connection. `server.ts` calls it on SIGTERM.

## 5. Scheduler

Cadences are named, documented constants, offset from the top of the hour when several
would otherwise collide. Registration goes through injected deps so it is testable
without Redis, and uses `upsertJobScheduler`, which is idempotent across restarts.

```ts
/** :15 past the hour, clear of the on-the-hour jobs. */
export const REPORT_SWEEP_SCHEDULE = "15 * * * *";
export const SCHEDULER_JOB_RETENTION: JobsOptions = { removeOnComplete: 100, removeOnFail: 500 };

export interface SchedulerDeps {
	upsertReportSweep(pattern: string, opts: JobsOptions): Promise<unknown>;
}

export async function registerRepeatableJobs(deps: SchedulerDeps = defaultSchedulerDeps()) {
	await deps.upsertReportSweep(REPORT_SWEEP_SCHEDULE, SCHEDULER_JOB_RETENTION);
}
```

A sweep that fans out per tenant enqueues one child job per tenant rather than doing
all the work itself, so one slow tenant cannot hold up the rest. Large fan-outs whose
completion matters use a BullMQ Flow: children per item, a parent that runs once all
children are terminal (with `ignoreDependencyOnFailure` so one bad item does not wedge it).

## 6. Testing

- **Processors**: call `processX(fakeJob, fakeDeps)` — no Redis, no DB. A fake job is
  `{ id, data, attemptsMade: 0, log: mock(), updateProgress: mock() } as unknown as Job<P>`.
  Cover success, each failure step (assert the thrown message names the step), and the
  "skipped" paths.
- **Enqueue helpers**: set `handle.queue = fakeQueue` (restore after) and assert the
  job name, payload and options — the dedup id and retry policy are the contract.
- **Registry**: pin concurrency and limiter per queue; assert `toBullMqProcessor` does not
  pass the token through.
- **Scheduler**: call `registerRepeatableJobs(fakeDeps)` and assert every schedule.
- **Worker test preload** (`bunfig.toml` `[test] preload`): sets `NODE_ENV=test` and
  placeholder env so env validation passes without real credentials.
- Turbo: the worker's `dev` task lists `REDIS_URL` (and everything else it reads) in
  `passThroughEnv`; `docker-compose.yml` gains a `redis:7-alpine` service with a healthcheck.

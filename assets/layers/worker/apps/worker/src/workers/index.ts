import { closeJobsConnection, getJobsConnection, hasJobsConnection } from "@__SCOPE__/jobs/connection";
import { closeQueues } from "@__SCOPE__/jobs/queues";
import { createLogger } from "@__SCOPE__/logger";
import { type Job, Worker } from "bullmq";
import { toBullMqProcessor, WORKER_DEFS, type WorkerDef } from "./registry";
import { registerRepeatableJobs } from "./scheduler";

const log = createLogger("workers");

export type StartWorkersResult = {
	started: boolean;
	workers: number;
	redis: boolean;
};

type ClosableWorker = { close(): Promise<void> };

const live: ClosableWorker[] = [];
let started = false;

/**
 * One BullMQ Worker per `WORKER_DEFS` entry, then the schedules.
 *
 * A NO-OP without `REDIS_URL`: that is what lets `bun run dev` and every unit test
 * boot without Redis. A DEPLOYED worker cannot reach this state — `lib/env.ts` makes
 * `REDIS_URL` required whenever `DEPLOYMENT_ENVIRONMENT` is set — so "booted with
 * nothing to do" never masks a missing configuration in production.
 *
 * The workers share the one lazy connection from `@__SCOPE__/jobs/connection`; BullMQ
 * duplicates it for each worker's blocking client and leaves the original open for us
 * to close at shutdown.
 */
export async function startWorkers(): Promise<StartWorkersResult> {
	if (started) return { started: true, workers: live.length, redis: hasJobsConnection() };
	if (!hasJobsConnection()) {
		log.info("workers disabled", { reason: "REDIS_URL is not set" });
		return { started: false, workers: 0, redis: false };
	}
	const connection = getJobsConnection();
	if (!connection) return { started: false, workers: 0, redis: false };

	for (const def of WORKER_DEFS) {
		const worker = new Worker(def.name, toBullMqProcessor(def), {
			connection,
			concurrency: def.concurrency,
			...(def.limiter ? { limiter: def.limiter } : {}),
		});
		worker.on("failed", (job, error) => onFailed(def, job, error));
		live.push(worker);
	}

	await registerRepeatableJobs();
	started = true;
	log.info("workers started", { workers: live.length, queues: WORKER_DEFS.map((def) => def.name) });
	return { started: true, workers: live.length, redis: true };
}

/** Logs ids only — never the payload. Calls `onFinalFailure` once retries are exhausted. */
function onFailed(def: WorkerDef, job: Job | undefined, error: Error): void {
	if (!job) {
		log.error("job failed without a job handle", { queue: def.name, cause: error.message });
		return;
	}
	const attempts = job.opts.attempts ?? 1;
	const context = { queue: def.name, jobId: job.id, attempt: job.attemptsMade, attempts, cause: error.message };
	if (job.attemptsMade < attempts) {
		log.warn("job attempt failed", context);
		return;
	}
	log.error("job failed permanently", context);
	if (!def.onFinalFailure) return;
	void def.onFinalFailure(job).catch((failure: unknown) => {
		log.error("final-failure hook failed", {
			queue: def.name,
			jobId: job.id,
			cause: failure instanceof Error ? failure.message : String(failure),
		});
	});
}

/**
 * Drains in the reverse order of startup. `worker.close()` waits for the jobs this
 * worker is running to finish, which is the graceful part; then the queues and the
 * shared connection go.
 */
export async function stopWorkers(): Promise<void> {
	const open = live.splice(0, live.length);
	await Promise.all(open.map((worker) => worker.close()));
	await closeQueues();
	await closeJobsConnection();
	started = false;
	log.info("workers stopped", { workers: open.length });
}

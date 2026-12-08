import { QUEUE, type QueueName } from "@__SCOPE__/jobs/queues";
import type { Job } from "bullmq";
import { processReportSweep } from "@/processors/report-sweep";

export type WorkerDef = {
	name: QueueName;
	concurrency: number;
	limiter?: { max: number; duration: number };
	processor: (job: Job) => Promise<unknown>;
	onFinalFailure?: (job: Job) => Promise<void>;
};

/**
 * One entry per queue. Concurrency is a COST and CORRECTNESS decision, not a tuning
 * knob, so every entry says why it is what it is. `registry.test.ts` pins the values
 * and asserts every declared queue has exactly one worker: a queue with none would
 * accept jobs that nobody ever processes, and nothing else would notice.
 */
export const WORKER_DEFS: WorkerDef[] = [
	// A sweep must never overlap itself — two runs would refresh the same reports twice.
	{ name: QUEUE.reportSweep, concurrency: 1, processor: processReportSweep },
];

/**
 * BullMQ calls a processor as `(job, token)`. Passing `def.processor` through directly
 * would hand the worker's token to the `deps` parameter and silently replace the
 * defaults with a string, so the processor would run against its fake. Wrap it.
 */
export function toBullMqProcessor(def: WorkerDef): (job: Job, token?: string) => Promise<unknown> {
	return (job) => def.processor(job);
}

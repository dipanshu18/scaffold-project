import { type Job, type JobSchedulerTemplateOptions, type JobsOptions, Queue } from "bullmq";
import { getJobsConnection } from "./connection";

/** Every queue the product has. One entry per queue file; the worker registry covers them all. */
export const QUEUE = {
	reportSweep: "report-sweep",
} as const;
export type QueueName = (typeof QUEUE)[keyof typeof QUEUE];

/**
 * Retry policy lives WITH the queue, never at a call site: five exponential attempts
 * rides out a provider blip, and `removeOn*` bounds what Redis keeps once jobs finish.
 * A queue that needs different behaviour overrides `attempts`, not the whole object.
 */
export const DEFAULT_RETRY: JobsOptions = {
	attempts: 5,
	backoff: { type: "exponential", delay: 3_000 },
	removeOnComplete: 1_000,
	removeOnFail: 5_000,
};

/**
 * The slice of BullMQ's `Queue` this package uses. BullMQ types `add` through a
 * conditional type over the queue's PAYLOAD, which TypeScript cannot resolve while
 * that payload is still generic — so the surface producers rely on is pinned here and
 * the one cast lives in `defineQueue`, at the seam.
 */
export type PayloadQueue<TPayload> = {
	add(name: string, data: TPayload, opts?: JobsOptions): Promise<Job<TPayload>>;
	upsertJobScheduler(
		schedulerId: string,
		repeat: { pattern: string },
		template?: { name?: string; data?: TPayload; opts?: JobSchedulerTemplateOptions }
	): Promise<Job<TPayload>>;
	obliterate(opts?: { force?: boolean }): Promise<void>;
	close(): Promise<void>;
};

export type QueueHandle<TPayload> = {
	name: QueueName;
	/** Constructed on FIRST ACCESS; `null` without Redis. Writable as a test seam. */
	queue: PayloadQueue<TPayload> | null;
	enqueue(jobName: string, payload: TPayload, opts?: JobsOptions): Promise<Job<TPayload>>;
};

type ClosableQueue = { close(): Promise<void> };

/** Only what was actually built — reading every handle to close it would construct the rest. */
const live: ClosableQueue[] = [];

/**
 * A queue HANDLE, not a queue: `new Queue()` dials Redis immediately, so building one
 * at module scope keeps any process that imports the producer alive. The getter below
 * is the ONE place a queue is constructed; `queue-contract.contract.test.ts` fails the
 * build if that stops being true.
 */
export function defineQueue<TPayload>(name: QueueName): QueueHandle<TPayload> {
	let queue: PayloadQueue<TPayload> | null = null;
	const handle: QueueHandle<TPayload> = {
		name,
		get queue() {
			if (queue) return queue;
			const connection = getJobsConnection();
			if (!connection) return null;
			const created = new Queue<TPayload>(name, { connection });
			const payloadQueue = created as unknown as PayloadQueue<TPayload>;
			queue = payloadQueue;
			live.push(payloadQueue);
			return payloadQueue;
		},
		set queue(next) {
			if (next === queue) return;
			queue = next;
			if (next) live.push(next);
		},
		async enqueue(jobName, payload, opts = DEFAULT_RETRY) {
			const target = handle.queue;
			if (!target) throw new Error(`${name} queue unavailable: REDIS_URL is not set`);
			return target.add(jobName, payload, opts);
		},
	};
	return handle;
}

/** Closes every queue this process built. Called on shutdown, before the connection closes. */
export async function closeQueues(): Promise<void> {
	const open = live.splice(0, live.length);
	await Promise.all(open.map((queue) => queue.close()));
}

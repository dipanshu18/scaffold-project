import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { QueueEvents, Worker } from "bullmq";
import { closeJobsConnection, getJobsConnection } from "./connection";
import { closeQueues, DEFAULT_RETRY } from "./queues";
import { type ReportSweepPayload, reportSweepQueue } from "./report-sweep";

/** Real Redis only: `bun run test:integration` (RUN_INTEGRATION=1 plus REDIS_URL). */
const ENABLED = process.env.RUN_INTEGRATION === "1" && Boolean(process.env.REDIS_URL);

/**
 * The wiring the unit tests cannot prove: a queue handle, a real BullMQ Worker and the
 * shared connection actually move a job from one end to the other. Fakes assert the
 * contract; this proves BullMQ accepts it.
 */
describe.skipIf(!ENABLED)("report-sweep against real Redis", () => {
	let worker: Worker<ReportSweepPayload, { ok: boolean }> | undefined;
	let events: QueueEvents | undefined;

	beforeAll(async () => {
		const connection = getJobsConnection();
		if (!connection) return;
		const queue = reportSweepQueue.queue;
		if (!queue) throw new Error("report-sweep queue unavailable");
		await queue.obliterate({ force: true });

		worker = new Worker<ReportSweepPayload, { ok: boolean }>(
			"report-sweep",
			async (job) => ({ ok: job.data.tenantId === "tenant-1" }),
			{ connection }
		);
		events = new QueueEvents("report-sweep", { connection });
		await Promise.all([worker.waitUntilReady(), events.waitUntilReady()]);
	});

	afterAll(async () => {
		await events?.close();
		await worker?.close();
		await closeQueues();
		await closeJobsConnection();
	});

	test("a real worker processes an enqueued job and returns its summary", async () => {
		if (!events) throw new Error("QueueEvents was not started");
		const completed = new Promise<{ returnvalue: unknown }>((resolve) => {
			events?.on("completed", (args) => resolve(args));
		});

		const job = await reportSweepQueue.enqueue("sweep", { tenantId: "tenant-1" }, { ...DEFAULT_RETRY, attempts: 1 });

		expect(job.id).toBeDefined();
		expect((await completed).returnvalue).toEqual({ ok: true });
	});
});

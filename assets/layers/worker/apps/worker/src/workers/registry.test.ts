import { describe, expect, mock, test } from "bun:test";
import { QUEUE } from "@__SCOPE__/jobs/queues";
import type { Job } from "bullmq";
import { toBullMqProcessor, WORKER_DEFS } from "./registry";

describe("WORKER_DEFS", () => {
	test("pins one worker per declared queue, with its concurrency and limiter", () => {
		expect(WORKER_DEFS.map((def) => [def.name, def.concurrency, def.limiter ?? null])).toEqual([
			[QUEUE.reportSweep, 1, null],
		]);
	});

	test("every queue in QUEUE has a worker", () => {
		expect(WORKER_DEFS.map((def) => def.name).sort()).toEqual(Object.values(QUEUE).sort());
	});
});

describe("toBullMqProcessor", () => {
	test("does not forward BullMQ's token into the processor's parameters", async () => {
		const job = { id: "1", data: {}, attemptsMade: 0 } as unknown as Job;
		const processor = mock(async (_job: Job) => "done");

		await toBullMqProcessor({ name: QUEUE.reportSweep, concurrency: 1, processor })(job, "bullmq-token");

		expect(processor).toHaveBeenCalledWith(job);
		expect(processor.mock.calls[0]).toHaveLength(1);
	});
});

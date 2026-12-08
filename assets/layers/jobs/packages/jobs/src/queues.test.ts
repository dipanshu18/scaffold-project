import { afterEach, describe, expect, mock, test } from "bun:test";
import { setRedisUrl } from "@__SCOPE__/redis/connection";
import type { Job } from "bullmq";
import { closeQueues, DEFAULT_RETRY, defineQueue, type PayloadQueue, QUEUE } from "./queues";

type Payload = { tenantId: string };

function fakeQueue() {
	const add = mock(
		async (_name: string, _payload: Payload, _opts?: unknown) => ({ id: "job-1" }) as unknown as Job<Payload>
	);
	const close = mock(async () => {});
	return { add, close, queue: { add, close } as unknown as PayloadQueue<Payload> };
}

afterEach(async () => {
	await closeQueues();
	setRedisUrl(undefined);
});

describe("defineQueue", () => {
	test("enqueue adds the job with its payload and the queue's own retry policy", async () => {
		const fake = fakeQueue();
		const handle = defineQueue<Payload>(QUEUE.reportSweep);
		handle.queue = fake.queue;

		await handle.enqueue("sweep", { tenantId: "tenant-1" });

		expect(handle.name).toBe(QUEUE.reportSweep);
		expect(fake.add).toHaveBeenCalledWith("sweep", { tenantId: "tenant-1" }, DEFAULT_RETRY);
	});

	test("enqueue without Redis fails loudly instead of dropping the work", async () => {
		setRedisUrl(null);
		const handle = defineQueue<Payload>(QUEUE.reportSweep);

		await expect(handle.enqueue("sweep", { tenantId: "tenant-1" })).rejects.toThrow(
			"report-sweep queue unavailable: REDIS_URL is not set"
		);
	});

	test("closeQueues closes the queues this process built, exactly once", async () => {
		const fake = fakeQueue();
		const handle = defineQueue<Payload>(QUEUE.reportSweep);
		handle.queue = fake.queue;

		await closeQueues();
		await closeQueues();

		expect(fake.close).toHaveBeenCalledTimes(1);
	});
});

import { afterEach, describe, expect, mock, test } from "bun:test";
import { setRedisUrl } from "@__SCOPE__/redis/connection";
import type { Job, JobsOptions } from "bullmq";
import { closeQueues, DEFAULT_RETRY, type PayloadQueue } from "./queues";
import { enqueueReportSweep, type ReportSweepPayload, reportSweepQueue } from "./report-sweep";

function fakeQueue() {
	const add = mock(
		async (_name: string, _payload: ReportSweepPayload, _opts?: JobsOptions) =>
			({ id: "job-1" }) as unknown as Job<ReportSweepPayload>
	);
	const close = mock(async () => {});
	return { add, close, queue: { add, close } as unknown as PayloadQueue<ReportSweepPayload> };
}

afterEach(async () => {
	await closeQueues();
	reportSweepQueue.queue = null;
	setRedisUrl(undefined);
});

describe("enqueueReportSweep", () => {
	test("adds the sweep with the queue's retry policy plus per-tenant deduplication", async () => {
		const fake = fakeQueue();
		reportSweepQueue.queue = fake.queue;

		await enqueueReportSweep({ tenantId: "tenant-1" });

		expect(fake.add).toHaveBeenCalledWith(
			"sweep",
			{ tenantId: "tenant-1" },
			{
				...DEFAULT_RETRY,
				deduplication: { id: "report-sweep-tenant-1", keepLastIfActive: true },
			}
		);
	});

	test("a global sweep and a tenant sweep never collapse into each other", async () => {
		const fake = fakeQueue();
		reportSweepQueue.queue = fake.queue;

		await enqueueReportSweep({});
		await enqueueReportSweep({ tenantId: "tenant:1" });

		expect(fake.add.mock.calls[0]?.[2]?.deduplication?.id).toBe("report-sweep-all");
		expect(fake.add.mock.calls[1]?.[2]?.deduplication?.id).toBe("report-sweep-tenant%3A1");
	});

	test("without Redis the enqueue fails loudly instead of dropping work", async () => {
		setRedisUrl(null);
		reportSweepQueue.queue = null;

		await expect(enqueueReportSweep({ tenantId: "tenant-1" })).rejects.toThrow(/queue unavailable/);
	});
});

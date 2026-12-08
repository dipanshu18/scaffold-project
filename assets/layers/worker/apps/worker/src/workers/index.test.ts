import { afterEach, describe, expect, test } from "bun:test";
import { resetJobsConnection } from "@__SCOPE__/jobs/connection";
import { setRedisUrl } from "@__SCOPE__/redis/connection";
import { startWorkers, stopWorkers } from "./index";

afterEach(async () => {
	await stopWorkers();
	setRedisUrl(undefined);
	resetJobsConnection();
});

describe("workers without Redis", () => {
	test("startWorkers is a no-op, not an error", async () => {
		setRedisUrl(null);
		resetJobsConnection();

		expect(await startWorkers()).toEqual({ started: false, workers: 0, redis: false });
	});

	test("stopWorkers is safe when nothing started", async () => {
		setRedisUrl(null);
		resetJobsConnection();

		await expect(stopWorkers()).resolves.toBeUndefined();
	});
});

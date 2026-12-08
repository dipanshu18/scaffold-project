import { afterEach, describe, expect, test } from "bun:test";
import { setRedisUrl } from "@__SCOPE__/redis/connection";
import { closeJobsConnection, getJobsConnection, hasJobsConnection, resetJobsConnection } from "./connection";

afterEach(async () => {
	await closeJobsConnection();
	setRedisUrl(undefined);
	resetJobsConnection();
});

describe("jobs connection", () => {
	test("no REDIS_URL means no connection, and nothing dials", async () => {
		setRedisUrl(null);
		resetJobsConnection();
		expect(hasJobsConnection()).toBe(false);
		expect(getJobsConnection()).toBeNull();
		// A no-op close must not throw either: shutdown runs whether or not Redis was used.
		await expect(closeJobsConnection()).resolves.toBeUndefined();
	});

	test("the configured/not-configured answer follows REDIS_URL without opening a client", () => {
		setRedisUrl(null);
		expect(hasJobsConnection()).toBe(false);

		// hasJobsConnection() is deliberately side-effect free, so this assertion is safe:
		// nothing here dials, and afterEach resets the override.
		setRedisUrl("redis://localhost:6379");
		expect(hasJobsConnection()).toBe(true);
	});
});

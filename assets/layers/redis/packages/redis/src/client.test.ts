import { afterEach, describe, expect, test } from "bun:test";
import { type RedisClient, closeRedisClient, createRedisClient } from "./client";
import { setRedisUrl } from "./connection";

afterEach(() => {
	setRedisUrl(undefined);
});

/** The close path only calls `quit`/`disconnect`, so the fake needs exactly those. */
function fakeClient(quit: () => Promise<unknown>) {
	const calls = { quit: 0, disconnect: 0 };
	const client = {
		quit: () => {
			calls.quit++;
			return quit();
		},
		disconnect: () => {
			calls.disconnect++;
		},
	} as unknown as RedisClient;
	return { client, calls };
}

describe("createRedisClient", () => {
	test("is null when Redis is not configured", () => {
		setRedisUrl(null);
		expect(createRedisClient("cache")).toBeNull();
	});
});

describe("closeRedisClient", () => {
	test("a missing client is a no-op", async () => {
		await expect(closeRedisClient(null)).resolves.toBeUndefined();
	});

	test("quits an open client once", async () => {
		const { client, calls } = fakeClient(async () => "OK");
		await closeRedisClient(client);
		expect(calls).toEqual({ quit: 1, disconnect: 0 });
	});

	test("disconnects when quit never answers, so shutdown cannot hang", async () => {
		const { client, calls } = fakeClient(() => new Promise(() => {}));
		await closeRedisClient(client, 10);
		expect(calls).toEqual({ quit: 1, disconnect: 1 });
	});

	test("disconnects when quit rejects", async () => {
		const { client, calls } = fakeClient(async () => {
			throw new Error("connection is closed");
		});
		await closeRedisClient(client);
		expect(calls).toEqual({ quit: 1, disconnect: 1 });
	});
});

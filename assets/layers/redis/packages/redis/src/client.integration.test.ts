/**
 * The wrapper against a real Redis: the compose service `bun run dev:services` starts,
 * or the service container CI provides.
 *
 * Skipped unless RUN_INTEGRATION=1 AND REDIS_URL is set, so `bun test` stays offline and
 * the integration script is the one place a server is required.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { type RedisClient, closeRedisClient, createRedisClient } from "./client";

const enabled = process.env.RUN_INTEGRATION === "1" && Boolean(process.env.REDIS_URL);
const suite = enabled ? describe : describe.skip;

/** Resolves once the socket can carry commands; rejects on a connection error. */
function ready(client: RedisClient | null): Promise<void> {
	if (!client) throw new Error("REDIS_URL is set but no client was created");
	return new Promise((resolve, reject) => {
		if (client.status === "ready") return resolve();
		client.once("ready", () => resolve());
		client.once("error", reject);
	});
}

suite("Redis integration", () => {
	let client: RedisClient | null = null;
	const key = `scaffold:test:${crypto.randomUUID()}`;

	beforeAll(async () => {
		client = createRedisClient("cache");
		// The cache profile has no offline queue: a command sent before the socket is
		// ready is rejected rather than buffered, so wait for the connection first.
		await ready(client);
	});

	afterAll(async () => {
		if (client?.status === "ready") await client.del(key);
		await closeRedisClient(client);
	});

	test("connects, round-trips a value and reports its TTL", async () => {
		if (!client) throw new Error("REDIS_URL is set but no client was created");
		expect(await client.ping()).toBe("PONG");

		await client.set(key, "ok", "EX", 30);
		expect(await client.get(key)).toBe("ok");
		expect(await client.ttl(key)).toBeGreaterThan(0);
	});
});

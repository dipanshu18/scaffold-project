/**
 * Cache-aside against a real Redis: `bun run dev:services` starts one, or CI's
 * `redis-integration` job provides it. Skipped unless RUN_INTEGRATION=1 and REDIS_URL.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { closeRedisClient, createRedisClient, type RedisClient } from "@__SCOPE__/redis/client";
import { type Cache, type CacheStore, createCache } from "./cache";

const enabled = process.env.RUN_INTEGRATION === "1" && Boolean(process.env.REDIS_URL);
const suite = enabled ? describe : describe.skip;

suite("cache integration", () => {
	let client: RedisClient | null = null;
	let cache: Cache;
	const segment = crypto.randomUUID();
	const store = (): CacheStore => ({
		get: (key) => {
			if (!client) throw new Error("no client");
			return client.get(key);
		},
		set: (key, value, mode, ttlSeconds) => {
			if (!client) throw new Error("no client");
			return client.set(key, value, mode, ttlSeconds);
		},
		del: (key) => {
			if (!client) throw new Error("no client");
			return client.del(key);
		},
	});

	beforeAll(() => {
		// The `queue` profile waits for the connection, so the first command is not
		// rejected while the socket is still opening.
		client = createRedisClient("queue");
		cache = createCache({ store: store(), namespace: "scaffold-test" });
	});

	afterAll(async () => {
		if (client) await client.del(cache.key(segment));
		await closeRedisClient(client);
	});

	test("remember fills, reads back and drops", async () => {
		const key = cache.key(segment);
		expect(await cache.read(key)).toBeNull();

		const loaded = await cache.remember(key, 30, async () => ({ total: 12 }));
		expect(loaded).toEqual({ total: 12 });
		expect(await cache.read(key)).toEqual({ total: 12 });

		await cache.drop(key);
		expect(await cache.read(key)).toBeNull();
	});
});

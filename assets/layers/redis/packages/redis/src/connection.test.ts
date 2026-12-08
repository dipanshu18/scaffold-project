import { afterEach, describe, expect, test } from "bun:test";
import { getRedisUrl, hasRedis, profileOptions, REDIS_PROFILES, setRedisUrl } from "./connection";

afterEach(() => {
	setRedisUrl(undefined);
});

describe("getRedisUrl", () => {
	test("reads REDIS_URL from the environment when there is no override", () => {
		setRedisUrl(undefined);
		const previous = process.env.REDIS_URL;
		process.env.REDIS_URL = "redis://db:6379";
		try {
			expect(getRedisUrl()).toBe("redis://db:6379");
			expect(hasRedis()).toBe(true);
		} finally {
			if (previous === undefined) delete process.env.REDIS_URL;
			else process.env.REDIS_URL = previous;
		}
	});

	test("an empty URL counts as unset", () => {
		setRedisUrl("");
		expect(getRedisUrl()).toBeUndefined();
		expect(hasRedis()).toBe(false);
	});

	test("null forces 'no Redis' even when the environment has one", () => {
		const previous = process.env.REDIS_URL;
		process.env.REDIS_URL = "redis://db:6379";
		try {
			setRedisUrl(null);
			expect(getRedisUrl()).toBeUndefined();
		} finally {
			if (previous === undefined) delete process.env.REDIS_URL;
			else process.env.REDIS_URL = previous;
		}
	});
});

describe("profileOptions", () => {
	test("every profile resolves AAAA records", () => {
		for (const profile of REDIS_PROFILES) expect(profileOptions(profile).family).toBe(0);
	});

	test("a queue waits out a Redis restart; a cache fails fast", () => {
		expect(profileOptions("queue").maxRetriesPerRequest).toBeNull();
		expect(profileOptions("pubsub").maxRetriesPerRequest).toBeNull();

		const cache = profileOptions("cache");
		expect(cache.enableOfflineQueue).toBe(false);
		expect(cache.maxRetriesPerRequest).toBe(1);
		expect(cache.connectTimeout).toBe(2_000);
	});
});

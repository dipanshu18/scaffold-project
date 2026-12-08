import { describe, expect, test } from "bun:test";
import type { Logger, LogContext } from "@__SCOPE__/logger";
import { type CacheStore, createCache } from "./cache";
import { DEFAULT_TTL_SECONDS } from "./ttl.pure";

type SetCall = { key: string; value: string; mode: "EX"; ttlSeconds: number };

/** A store backed by a Map, with a switch to make the NEXT command fail. */
function fakeStore(options: { failEveryCall?: boolean } = {}) {
	const values = new Map<string, string>();
	const calls = { get: [] as string[], set: [] as SetCall[], del: [] as string[] };
	let failure: Error | undefined;

	const guard = (): void => {
		if (options.failEveryCall) throw new Error("cache is down");
		if (failure) throw failure;
	};

	const store: CacheStore = {
		get: async (key) => {
			calls.get.push(key);
			guard();
			return values.get(key) ?? null;
		},
		set: async (key, value, mode, ttlSeconds) => {
			calls.set.push({ key, value, mode, ttlSeconds });
			guard();
			values.set(key, value);
		},
		del: async (key) => {
			calls.del.push(key);
			guard();
			values.delete(key);
		},
	};

	return {
		store,
		values,
		calls,
		failNext: (error: Error) => {
			failure = error;
		},
	};
}

function fakeLogger() {
	const warnings: { message: string; context?: LogContext }[] = [];
	const noop = (): void => undefined;
	const logger: Logger = {
		debug: noop,
		info: noop,
		warn: (message, context) => void warnings.push({ message, context }),
		error: noop,
	};
	return { logger, warnings };
}

describe("createCache", () => {
	test("builds namespaced keys and refuses an invalid id", () => {
		const { store } = fakeStore();
		const cache = createCache({ store, namespace: "invoice" });
		expect(cache.key("acme", "1")).toBe("invoice:acme:1");
		expect(() => cache.key("")).toThrow(/Invalid cache key segment/);
	});

	test("read returns the parsed value, or null on a miss", async () => {
		const { store, values } = fakeStore();
		const cache = createCache({ store, namespace: "ns" });
		values.set("ns:1", JSON.stringify({ total: 42 }));

		expect(await cache.read<{ total: number }>("ns:1")).toEqual({ total: 42 });
		expect(await cache.read("ns:missing")).toBeNull();
	});

	test("read is a miss on invalid JSON or a refused parse, never a throw", async () => {
		const { store, values } = fakeStore();
		const cache = createCache({ store, namespace: "ns" });
		values.set("ns:broken", "{not json");
		values.set("ns:shape", JSON.stringify({ total: "not a number" }));

		expect(await cache.read("ns:broken")).toBeNull();
		const parse = (value: unknown): { total: number } => {
			const record = value as { total: number };
			if (typeof record.total !== "number") throw new Error("wrong shape");
			return record;
		};
		expect(await cache.read("ns:shape", parse)).toBeNull();
	});

	test("read is a miss when Redis is unreachable", async () => {
		const { store } = fakeStore({ failEveryCall: true });
		const log = fakeLogger();
		const cache = createCache({ store, namespace: "ns", logger: log.logger });
		expect(await cache.read("ns:1")).toBeNull();
		expect(log.warnings[0]).toMatchObject({ message: "cache unavailable", context: { operation: "read" } });
	});

	test("write serializes with the resolved TTL and swallows an outage", async () => {
		const { store, calls, failNext } = fakeStore();
		const cache = createCache({ store, namespace: "ns" });
		await cache.write("ns:1", { total: 1 }, 90);
		expect(calls.set[0]).toEqual({ key: "ns:1", value: '{"total":1}', mode: "EX", ttlSeconds: 90 });

		await cache.write("ns:2", { total: 2 });
		expect(calls.set[1]?.ttlSeconds).toBe(DEFAULT_TTL_SECONDS);

		failNext(new Error("cache is down"));
		await expect(cache.write("ns:3", { total: 3 })).resolves.toBeUndefined();
	});

	test("drop swallows an outage", async () => {
		const { store, failNext } = fakeStore();
		const cache = createCache({ store, namespace: "ns" });
		failNext(new Error("cache is down"));
		await expect(cache.drop("ns:1")).resolves.toBeUndefined();
	});

	test("remember returns a hit without loading", async () => {
		const { store, values } = fakeStore();
		const cache = createCache({ store, namespace: "ns" });
		values.set("ns:1", JSON.stringify({ total: 7 }));
		let loaded = 0;
		const value = await cache.remember("ns:1", 60, async () => {
			loaded++;
			return { total: 0 };
		});
		expect(value).toEqual({ total: 7 });
		expect(loaded).toBe(0);
	});

	test("remember loads, stores and returns on a miss", async () => {
		const { store, values } = fakeStore();
		const cache = createCache({ store, namespace: "ns" });
		const value = await cache.remember("ns:1", 30, async () => ({ total: 9 }));
		expect(value).toEqual({ total: 9 });
		expect(values.get("ns:1")).toBe('{"total":9}');
	});

	test("remember still returns the loaded value when the write fails", async () => {
		const { store, failNext } = fakeStore();
		const cache = createCache({ store, namespace: "ns" });
		failNext(new Error("cache is down"));
		await expect(cache.remember("ns:1", 30, async () => ({ total: 9 }))).resolves.toEqual({ total: 9 });
	});

	test("a loader failure propagates — that is the caller's failure channel", async () => {
		const { store } = fakeStore();
		const cache = createCache({ store, namespace: "ns" });
		await expect(
			cache.remember("ns:1", 30, async () => {
				throw new Error("db is down");
			})
		).rejects.toThrow(/db is down/);
	});
});

import type { Logger } from "@__SCOPE__/logger";
import { cacheKey } from "./keys.pure";
import { resolveTtl } from "./ttl.pure";

/**
 * The slice of a Redis client this package needs. Structural on purpose: an ioredis
 * client satisfies it, and a test passes a Map without a server.
 */
export type CacheStore = {
	get(key: string): Promise<string | null>;
	set(key: string, value: string, mode: "EX", ttlSeconds: number): Promise<unknown>;
	del(key: string): Promise<unknown>;
};

/** Turns the stored JSON back into the caller's type; a bad or stale value becomes a miss. */
export type CacheParser<T> = (value: unknown) => T;

export type Cache = {
	/** Builds a namespaced key. Throws on an invalid id — that is a programming error, not a miss. */
	key(...segments: string[]): string;
	/** The cached value, or `null` on a miss, invalid JSON, a parse failure or an unreachable Redis. */
	read<T>(key: string, parse?: CacheParser<T>): Promise<T | null>;
	/** Serializes and stores. Best effort: an unreachable Redis must not fail the request that filled it. */
	write(key: string, value: unknown, ttlSeconds?: number): Promise<void>;
	/** Invalidates one key. Best effort, like `write`. */
	drop(key: string): Promise<void>;
	/** Cache-aside: return the hit, else load, store, and return. `load` failures propagate. */
	remember<T>(key: string, ttlSeconds: number, load: () => Promise<T>, parse?: CacheParser<T>): Promise<T>;
};

export type CacheOptions = {
	store: CacheStore;
	/** The subsystem this cache belongs to (`invoice`, `org:acme`); every key starts with it. */
	namespace: string;
	logger?: Logger;
};

/**
 * A cache is OPTIONAL BY CONTRACT. Redis being down, slow, or unset degrades every
 * operation to the caller's loader; it never turns a read into an error. That is why
 * `read`/`write`/`drop` swallow and warn instead of returning a `Result` — there is
 * nothing for a caller to handle, and a `Result` would tempt one into failing a
 * request over a cache.
 */
export function createCache({ store, namespace, logger }: CacheOptions): Cache {
	const report = (operation: string, key: string, error: unknown): void => {
		logger?.warn("cache unavailable", {
			operation,
			key,
			cause: error instanceof Error ? error.message : String(error),
		});
	};

	const key = (...segments: string[]): string => {
		const built = cacheKey(namespace, ...segments);
		if (!built.success) throw new Error(`${built.error}: ${[namespace, ...segments].join(":")}`);
		return built.data;
	};

	async function read<T>(cacheKeyValue: string, parse?: CacheParser<T>): Promise<T | null> {
		let raw: string | null;
		try {
			raw = await store.get(cacheKeyValue);
		} catch (error) {
			report("read", cacheKeyValue, error);
			return null;
		}
		if (raw === null) return null;
		try {
			const value: unknown = JSON.parse(raw);
			return parse ? parse(value) : (value as T);
		} catch {
			// A value written by an older version, or one a parser refuses, is simply a miss.
			return null;
		}
	}

	async function write(cacheKeyValue: string, value: unknown, ttlSeconds?: number): Promise<void> {
		const serialized = JSON.stringify(value);
		if (serialized === undefined) return;
		try {
			await store.set(cacheKeyValue, serialized, "EX", resolveTtl(ttlSeconds));
		} catch (error) {
			report("write", cacheKeyValue, error);
		}
	}

	async function drop(cacheKeyValue: string): Promise<void> {
		try {
			await store.del(cacheKeyValue);
		} catch (error) {
			report("drop", cacheKeyValue, error);
		}
	}

	async function remember<T>(
		cacheKeyValue: string,
		ttlSeconds: number,
		load: () => Promise<T>,
		parse?: CacheParser<T>
	): Promise<T> {
		const hit = await read(cacheKeyValue, parse);
		if (hit !== null) return hit;
		const value = await load();
		await write(cacheKeyValue, value, ttlSeconds);
		return value;
	}

	return { key, read, write, drop, remember };
}

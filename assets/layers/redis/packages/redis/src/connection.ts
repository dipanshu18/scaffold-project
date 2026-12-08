import type { RedisOptions } from "ioredis";

/**
 * The ONE place a Redis connection is configured.
 *
 * Every consumer — BullMQ queues and workers, the cache, the Socket.IO adapter and
 * emitter — gets its options from here, so the settings that only matter on the
 * deploy network cannot drift between them. The one that bit in production:
 * `family: 0`. A platform's private network can be IPv6-only (`*.internal` resolves
 * to an AAAA record), and ioredis defaults to IPv4 — so a client built by hand
 * "works locally" and fails every command once deployed.
 *
 * ioredis, not Bun's native `RedisClient`: Bun's client connected to an IPv6-only
 * private Redis but failed every command (`ERR_REDIS_INVALID_RESPONSE`), and BullMQ
 * and the Socket.IO adapter are built and tested against ioredis anyway.
 *
 * This is the one sanctioned env read in the package: a connection string has no
 * sensible injection point below the composition root. It is read lazily — nothing
 * here runs at import time.
 */

/** What a connection is FOR decides how it behaves while Redis is unreachable. */
export const REDIS_PROFILES = ["queue", "pubsub", "cache"] as const;
export type RedisProfile = (typeof REDIS_PROFILES)[number];

/** Options every connection shares, whatever it is for. */
const SHARED_OPTIONS = {
	// Resolve AAAA as well as A records — see above.
	family: 0,
} as const satisfies RedisOptions;

/**
 * Per-profile behaviour. A `Record` over the union, so a new profile does not compile
 * until it has decided how it fails.
 */
const PROFILE_OPTIONS = {
	// BullMQ REQUIRES `null` for the blocking connections its workers hold, and a queue
	// command should wait out a Redis restart rather than fail the enqueue.
	queue: { maxRetriesPerRequest: null },
	// The Socket.IO adapter and emitter: a dropped connection keeps retrying. A publish
	// that fails is already best-effort at the call site.
	pubsub: { maxRetriesPerRequest: null },
	// A cache must FAIL FAST so the caller falls through to its loader: no offline
	// queue (a command while disconnected errors at once instead of waiting), one retry,
	// and a short connect timeout. A slow cache is worse than no cache.
	cache: { maxRetriesPerRequest: 1, enableOfflineQueue: false, connectTimeout: 2_000 },
} as const satisfies Record<RedisProfile, RedisOptions>;

/** Options for `new IORedis(url, options)`. */
export type ProfileOptions = RedisOptions;

export function profileOptions(profile: RedisProfile): ProfileOptions {
	return { ...SHARED_OPTIONS, ...PROFILE_OPTIONS[profile] };
}

/** Test seam: `undefined` reads the environment, `null` forces "no Redis", a string wins. */
let override: string | null | undefined;

/** The configured URL, or `undefined` when Redis is not configured. An empty string counts as unset. */
export function getRedisUrl(): string | undefined {
	if (override !== undefined) return override ? override : undefined;
	const url = process.env.REDIS_URL;
	return url ? url : undefined;
}

/**
 * Whether Redis is configured. Cheap and side-effect free — it opens nothing, which is
 * the point: call this to decide "can we enqueue / cache / fan out?" without building
 * a client just to find out there is no server.
 */
export function hasRedis(): boolean {
	return getRedisUrl() !== undefined;
}

/** Tests only. Pass `undefined` to go back to reading the environment. */
export function setRedisUrl(url: string | null | undefined): void {
	override = url;
}

/**
 * Connection OPTIONS (with the URL) for libraries that mint their own connections —
 * BullMQ creates a queue client, a blocking client per worker and an events client
 * from one options object, and closes them on `close()`. Throws when Redis is not
 * configured: check {@link hasRedis} first where "no Redis" is a normal state.
 */
export function redisConnectionOptions(profile: RedisProfile): ProfileOptions & { url: string } {
	const url = getRedisUrl();
	if (!url) throw new Error("REDIS_URL is not set");
	return { url, ...profileOptions(profile) };
}

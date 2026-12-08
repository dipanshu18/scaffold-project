import IORedis from "ioredis";
import { getRedisUrl, profileOptions, type RedisProfile } from "./connection";

export type RedisClient = IORedis;

/**
 * A new ioredis client for one purpose, or `null` when Redis is not configured.
 *
 * `null` rather than a throw, because "no Redis" is a normal state in local dev and
 * unit tests: the cache then always misses, the Socket.IO server keeps its in-memory
 * adapter, and the emitter publishes nowhere. A caller that cannot work without Redis
 * says so itself.
 *
 * **Never call this at module scope.** `new IORedis()` dials immediately, and the
 * `queue`/`pubsub` profiles retry forever, so a module-level client keeps any process
 * that merely imports the module alive — a build container with no Redis then never
 * exits. Build clients inside the function that needs them, behind a lazy getter.
 *
 * The caller OWNS the client and closes it (`await client.quit()`) on shutdown.
 */
export function createRedisClient(profile: RedisProfile): RedisClient | null {
	const url = getRedisUrl();
	if (!url) return null;
	return new IORedis(url, profileOptions(profile));
}

/**
 * Close a client, bounded. `quit()` waits for Redis to answer; against a server that
 * is down it would wait out the reconnect loop, which turns a shutdown into a hang.
 */
export async function closeRedisClient(client: RedisClient | null, timeoutMs = 2_000): Promise<void> {
	if (!client) return;
	const quit = client.quit().then(
		() => "quit" as const,
		() => "failed" as const
	);
	const timedOut = new Promise<"timeout">((resolve) => setTimeout(() => resolve("timeout"), timeoutMs).unref());
	if ((await Promise.race([quit, timedOut])) !== "quit") client.disconnect();
}

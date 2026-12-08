import { closeRedisClient, createRedisClient, type RedisClient } from "@__SCOPE__/redis/client";
import { hasRedis } from "@__SCOPE__/redis/connection";

/**
 * The BullMQ connection: ONE lazy ioredis client, built from `@__SCOPE__/redis`'s
 * `queue` profile, shared by every queue and worker in the process.
 *
 * **Never constructed at import time.** `new IORedis()` dials immediately and the queue
 * profile retries forever, so a module-scope connection keeps any process that merely
 * imports this package alive — a frontend build that reaches it transitively, or a
 * test run with no Redis. `queue-contract.contract.test.ts` fails the build on a
 * queue built at module scope; this file is the other half of that rule.
 *
 * BullMQ requires `maxRetriesPerRequest: null` on a connection it did not create (the
 * `queue` profile sets it) and duplicates the client for the blocking connection each
 * worker holds. It does NOT close a client handed to it, which is why
 * {@link closeJobsConnection} exists and why the worker calls it on SIGTERM.
 */
let connection: RedisClient | null | undefined;

/** The shared connection, or `null` when `REDIS_URL` is not configured. The first call connects. */
export function getJobsConnection(): RedisClient | null {
	if (connection === undefined) connection = createRedisClient("queue");
	return connection;
}

/**
 * Whether queues can be used, WITHOUT opening anything. Cheap and side-effect free —
 * call this to decide "can we enqueue?" rather than building a client just to find
 * out there is no server.
 */
export function hasJobsConnection(): boolean {
	return hasRedis();
}

/**
 * Closes the shared client at shutdown. Bounded: `quit()` against a Redis that is down
 * would otherwise wait out the reconnect loop and turn a drain into a hang.
 */
export async function closeJobsConnection(): Promise<void> {
	const client = connection;
	connection = undefined;
	await closeRedisClient(client ?? null);
}

/** Tests only: forget the cached client without closing it. */
export function resetJobsConnection(): void {
	connection = undefined;
}

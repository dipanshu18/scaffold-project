import { createLogger } from "@__SCOPE__/logger";
import { createRedisClient, type RedisClient } from "@__SCOPE__/redis/client";
import { closeRealtime as closeServerRealtime, createRealtime } from "@__SCOPE__/realtime/server";
import type { App } from "@/app";
import { getEnv } from "@/lib/env";

const log = createLogger("realtime");

type Live = {
	realtime: ReturnType<typeof createRealtime>;
	pub: RedisClient | null;
	sub: RedisClient | null;
};

/** One server per process; `lib/serve.ts` builds it once and `server.ts` closes it. */
let live: Live | null = null;

/**
 * Mounts Socket.IO on the API's `Bun.serve`.
 *
 * The engine only handles `/socket.io/*`; every other request still belongs to Elysia.
 * The Redis adapter is attached when Redis is configured (more than one replica
 * otherwise drops whichever sockets are not connected locally) and falls back to the
 * in-memory adapter, which is correct for one local process and for tests.
 */
export function attachRealtime(app: App) {
	const pub = createRedisClient("pubsub");
	const sub = createRedisClient("pubsub");
	const realtime = createRealtime({
		allowedOrigins: (getEnv().CORS_ORIGINS ?? "")
			.split(",")
			.map((origin) => origin.trim())
			.filter(Boolean),
		pubSub: pub && sub ? { pub, sub } : null,
		logger: log,
		// FAIL CLOSED. A template cannot know your session model, and accepting a
		// client-chosen user id would let anyone join anyone's room. Replace this with
		// the same lookup the HTTP guard uses (`auth.api.getSession({ headers })`,
		// reading the bearer token from `auth.token` or the upgrade request's cookie)
		// and return `{ userId, organizationId }`. Until then no socket connects.
		authenticate: () => null,
	});

	const handler = realtime.engine.handler();
	const fetch = (request: Request, server: Parameters<typeof realtime.engine.handleRequest>[1]) =>
		new URL(request.url).pathname.startsWith("/socket.io/") ? realtime.engine.handleRequest(request, server) : app.fetch(request);

	live = { realtime, pub, sub };
	return {
		fetch,
		websocket: handler.websocket,
		idleTimeout: handler.idleTimeout,
		maxRequestBodySize: handler.maxRequestBodySize,
	};
}

/** Drains sockets, then quits the adapter's pub/sub pair. Call after HTTP has stopped. */
export async function closeRealtime(): Promise<void> {
	const current = live;
	live = null;
	if (!current) return;
	await closeServerRealtime(current.realtime, [current.pub, current.sub]);
}

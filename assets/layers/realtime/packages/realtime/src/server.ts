import type { Logger } from "@__SCOPE__/logger";
import type { RedisClient } from "@__SCOPE__/redis/client";
import { Server as BunEngine } from "@socket.io/bun-engine";
import { createAdapter } from "@socket.io/redis-adapter";
import { Server as SocketServer } from "socket.io";
import {
	type ClientToServerEvents,
	type InterServerEvents,
	rooms,
	type ServerToClientEvents,
	type SocketData,
} from "./events";

/** What a connection presents before it is trusted. */
export type HandshakeAuth = {
	readonly auth: Record<string, unknown>;
	readonly headers: Record<string, string | string[] | undefined>;
};

/**
 * Resolves the connection's identity, or `null` to refuse it. NEVER trust an id the
 * client chose: look up the session the token/cookie names, exactly as an HTTP guard
 * would. The template's API-side factory refuses every connection until this is wired,
 * because a permissive default here is a vulnerability, not a missing feature.
 */
export type Authenticate = (handshake: HandshakeAuth) => SocketData | null;

export type RealtimeOptions = {
	authenticate: Authenticate;
	/** Browser origins admitted by CORS; pass the API's own list so the two cannot drift. */
	allowedOrigins: readonly string[];
	/**
	 * A dedicated publisher/subscriber pair (`@__SCOPE__/redis/client` with the `pubsub`
	 * profile). `null` keeps Socket.IO's in-memory adapter, which is correct for one
	 * process and required for tests; with more than one replica it silently drops
	 * whichever sockets are not connected locally.
	 */
	pubSub?: { pub: RedisClient; sub: RedisClient } | null;
	path?: string;
	logger?: Logger;
};

export type Realtime = {
	io: SocketServer<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;
	engine: BunEngine;
	redisAdapter: boolean;
};

/**
 * Builds the Socket.IO server on Bun's engine. Nothing here listens: the caller passes
 * the engine to `Bun.serve` (see `apps/api/src/realtime/index.ts`).
 *
 * The auth middleware runs BEFORE the connection event, so a socket that fails
 * authentication never joins a room and `socket.data` is always populated in handlers.
 */
export function createRealtime(options: RealtimeOptions): Realtime {
	const io = new SocketServer<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>({
		cors: {
			origin: (origin, callback) => {
				// A missing Origin is a non-browser client; the handshake auth is what decides.
				if (!origin || options.allowedOrigins.includes(origin)) {
					callback(null, true);
					return;
				}
				callback(new Error("origin not allowed"));
			},
			credentials: true,
		},
	});

	const engine = new BunEngine({ path: options.path ?? "/socket.io/" });
	io.bind(engine);

	io.use((socket, next) => {
		const data = options.authenticate({ auth: socket.handshake.auth ?? {}, headers: socket.handshake.headers });
		if (!data) {
			next(new Error("UNAUTHORIZED"));
			return;
		}
		socket.data = data;
		next();
	});

	io.on("connection", (socket) => {
		void socket.join(rooms.user(socket.data.userId));
		if (socket.data.organizationId) void socket.join(rooms.organization(socket.data.organizationId));
	});

	const redisAdapter = Boolean(options.pubSub);
	if (options.pubSub) io.adapter(createAdapter(options.pubSub.pub, options.pubSub.sub));
	options.logger?.info("socket.io adapter", { adapter: redisAdapter ? "redis" : "in-memory" });

	return { io, engine, redisAdapter };
}

/** Drains every socket, then closes the adapter's clients. Call on shutdown, after HTTP stops. */
export async function closeRealtime(realtime: Realtime, clients: readonly (RedisClient | null)[] = []): Promise<void> {
	await realtime.io.close();
	await Promise.all(
		clients.map(async (client) => {
			if (!client) return;
			try {
				await client.quit();
			} catch {
				client.disconnect();
			}
		})
	);
}

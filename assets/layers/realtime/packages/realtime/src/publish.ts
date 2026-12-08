import type { RedisClient } from "@__SCOPE__/redis/client";
import { Emitter } from "@socket.io/redis-emitter";
import { type NotificationPayload, rooms, type ServerToClientEvents } from "./events";

/**
 * Publishing from a process that holds NO sockets (a worker). The Redis emitter writes
 * to the same channel the adapter subscribes to, so every API replica delivers the event
 * to its own clients.
 *
 * Strictly best-effort and never throwing: the durable row already exists by the time
 * this runs, and a dropped event costs a stale badge until the client refetches, which
 * it does on reconnect.
 */
export type RealtimePublisher = {
	notificationNew(userId: string, payload: NotificationPayload): void;
};

/** `null` when Redis is unconfigured — the caller then has nowhere to publish, and that is fine. */
export function createPublisher(client: RedisClient | null): RealtimePublisher | null {
	if (!client) return null;
	const emitter = new Emitter<ServerToClientEvents>(client);
	return {
		notificationNew(userId, payload) {
			try {
				emitter.to(rooms.user(userId)).emit("notification:new", payload);
			} catch {
				// Best effort: a notification is durable in the database either way.
			}
		},
	};
}

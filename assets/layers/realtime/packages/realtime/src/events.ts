/**
 * The realtime contract, browser-safe: event payloads, the socket data an authenticated
 * connection carries, and the ONE place a room name is built.
 *
 * A room key is an authorization boundary, so it is never assembled by hand at an emit
 * site: a typo in either the join or the emit is a silently undelivered event, and a
 * client-chosen id would join any room it named. `room()` refuses ids outside the id
 * alphabet, and every join below uses identity the server resolved at handshake.
 */
const ROOM_ID = /^[A-Za-z0-9_-]{1,128}$/;

function room(prefix: string, id: string): string {
	if (!ROOM_ID.test(id)) throw new Error(`Invalid realtime room id (${prefix})`);
	return `${prefix}:${id}`;
}

export const rooms = {
	/** One person's devices. */
	user: (userId: string): string => room("user", userId),
	/** Everyone in an organisation, for an org-wide announcement. */
	organization: (organizationId: string): string => room("org", organizationId),
} as const;

/** The smallest payload that can paint a toast or move a badge; REST stays authoritative. */
export type NotificationPayload = {
	readonly id: string;
	readonly kind: string;
};

/**
 * Everything the server sends. Add an event here and every producer and client sees the
 * new name and payload type — there is no untyped channel.
 */
export type ServerToClientEvents = {
	"notification:new": (payload: NotificationPayload) => void;
};

/** Clients do not push in this template: writes go through the HTTP API. */
export type ClientToServerEvents = Record<string, never>;
export type InterServerEvents = Record<string, never>;

/** Attached after the handshake authenticates; `socket.data` is typed by it. */
export type SocketData = {
	readonly userId: string;
	readonly organizationId?: string;
};

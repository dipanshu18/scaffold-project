import type { EmailMessage, EmailTransport } from "../transport";

export type MemoryTransport = EmailTransport & {
	/** Every message "sent", oldest first. */
	readonly sent: EmailMessage[];
	/** Make the next send reject with `error` (once). */
	failNext(error: Error): void;
};

/**
 * Captures messages instead of sending them. For tests — unit and integration — that
 * need to read what was "sent" (a sign-in code, a link) without a provider or a log.
 */
export function createMemoryTransport(): MemoryTransport {
	const sent: EmailMessage[] = [];
	let nextFailure: Error | undefined;
	return {
		kind: "memory",
		sent,
		failNext: (error) => {
			nextFailure = error;
		},
		send: async (message) => {
			if (nextFailure) {
				const failure = nextFailure;
				nextFailure = undefined;
				throw failure;
			}
			sent.push(message);
		},
	};
}

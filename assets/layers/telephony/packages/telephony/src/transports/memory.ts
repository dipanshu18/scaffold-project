import type { CallRequest, SmsMessage, TelephonyTransport } from "../transport";

export type MemoryTransport = TelephonyTransport & {
	/** Every text "sent", oldest first. */
	readonly sms: SmsMessage[];
	/** Every call "placed", oldest first. */
	readonly calls: CallRequest[];
	/** Make the next send or call reject with `error` (once). */
	failNext(error: Error): void;
};

/**
 * Captures texts and calls instead of sending them, for tests that read what was "sent"
 * (a code, a link). It claims to reach phones by default so tests exercise the delivery
 * gate exactly as a real transport meets it.
 */
export function createMemoryTransport(options: { reachesPhones?: boolean } = {}): MemoryTransport {
	const sms: SmsMessage[] = [];
	const calls: CallRequest[] = [];
	let nextFailure: Error | undefined;
	let counter = 0;
	const takeFailure = (): void => {
		if (!nextFailure) return;
		const failure = nextFailure;
		nextFailure = undefined;
		throw failure;
	};
	return {
		kind: "memory",
		reachesPhones: options.reachesPhones ?? true,
		sms,
		calls,
		failNext: (error) => {
			nextFailure = error;
		},
		sendSms: async (message) => {
			takeFailure();
			sms.push(message);
			counter += 1;
			return { providerId: `SM-memory-${counter}` };
		},
		startCall: async (call) => {
			takeFailure();
			calls.push(call);
			counter += 1;
			return { providerId: `CA-memory-${counter}` };
		},
	};
}

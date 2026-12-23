export type RefusalReason = "recipient-opted-out" | "invalid-recipient" | "other";

/**
 * A provider said no for a reason the messenger acts on (record an opt-out, report a bad
 * number). Anything else a transport throws is a plain `Error`.
 */
export class TelephonyRefusal extends Error {
	constructor(
		message: string,
		public readonly reason: RefusalReason,
		public readonly providerCode?: string
	) {
		super(message);
		this.name = new.target.name;
	}
}

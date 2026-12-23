import type { Logger } from "@__SCOPE__/logger";
import { err, ok, type Result } from "@__SCOPE__/types/result";
import { chooseTransport } from "./transport-choice.pure";
import { createConsoleTransport } from "./transports/console";
import { createTwilioTransport, type TwilioFetch } from "./transports/twilio";

/** One outbound text. `to` and `from` are E.164. */
export type SmsMessage = {
	from: string;
	to: string;
	body: string;
	statusCallbackUrl?: string;
};

/** One outbound call, driven by inline TwiML (build it with `./twiml`). */
export type CallRequest = {
	from: string;
	to: string;
	twiml: string;
	statusCallbackUrl?: string;
};

export type TransportKind = "twilio" | "console" | "memory";

/** The provider's id for what it accepted (a Twilio `SM…`/`CA…` sid). Store it to match status callbacks. */
export type Accepted = { providerId: string };

/**
 * Sends one text or starts one call. Both THROW on failure — the transport is the edge
 * that talks to the provider — and the messenger turns that into a `Result`.
 *
 * `reachesPhones` says whether a send can land on a real handset. The delivery gate
 * only limits a transport that can.
 */
export type TelephonyTransport = {
	readonly kind: TransportKind;
	readonly reachesPhones: boolean;
	sendSms(message: SmsMessage): Promise<Accepted>;
	startCall(call: CallRequest): Promise<Accepted>;
};

/**
 * The composition helper an app calls once at boot. A misconfiguration comes back as an
 * error RESULT for the app to throw at its edge (so the deploy fails its health check),
 * never as a silent downgrade to printing texts.
 */
export function createTransport(input: {
	environment: string | undefined;
	accountSid: string | undefined;
	authToken: string | undefined;
	fetch?: TwilioFetch;
	logger?: Logger;
}): Result<TelephonyTransport> {
	const choice = chooseTransport(input);
	switch (choice.kind) {
		case "twilio":
			return ok(
				createTwilioTransport({
					accountSid: choice.accountSid,
					authToken: choice.authToken,
					...(input.fetch ? { fetch: input.fetch } : {}),
				})
			);
		case "console":
			return ok(createConsoleTransport({ environment: input.environment, logger: input.logger }));
		case "misconfigured":
			return err(choice.reason);
		default:
			return assertNever(choice);
	}
}

function assertNever(value: never): never {
	throw new Error(`Unhandled transport choice: ${JSON.stringify(value)}`);
}

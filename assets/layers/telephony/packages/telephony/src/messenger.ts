import { createLogger, type Logger } from "@__SCOPE__/logger";
import { type CountryCode, toE164 } from "@__SCOPE__/phone/phone";
import { type AsyncResult, err, errWithDetail, ok } from "@__SCOPE__/types/result";
import { type Channel, decideDelivery, type SkipReason } from "./delivery-gate.pure";
import { bodyPrefix } from "./environment.pure";
import type { OptOutStore } from "./opt-outs";
import { TelephonyRefusal } from "./refusal";
import type { Accepted, TelephonyTransport } from "./transport";

/** Twilio's hard limit; longer bodies are refused, and each 153/67 characters is billed as a segment. */
export const MAX_SMS_LENGTH = 1600;

export const SMS_SEND_FAILED = "Text message could not be sent";
export const CALL_START_FAILED = "Call could not be started";
export const INVALID_RECIPIENT = "Not a valid phone number";
export const MESSAGE_TOO_LONG = `Keep a text message under ${MAX_SMS_LENGTH} characters`;
export const OPT_OUT_LOOKUP_FAILED = "Could not confirm the recipient has not opted out";

/** A skip is a success: the caller (often a queue job) completes instead of retrying. */
export type Delivery = { status: "sent"; providerId: string } | { status: "skipped"; reason: SkipReason };

export type Messenger = {
	/** `Result`, never a throw: a caller decides whether a failed text fails the request. */
	sendSms(input: { to: string; body: string }): AsyncResult<Delivery>;
	/** Places a call that runs `twiml` when answered (build it with `./twiml`). */
	startCall(input: { to: string; twiml: string }): AsyncResult<Delivery>;
};

export type MessengerOptions = {
	transport: TelephonyTransport;
	/** The sending number, E.164. */
	from: string;
	/** `DEPLOYMENT_ENVIRONMENT`; decides the body marker and the test-number gate. */
	environment: string | null | undefined;
	optOuts: OptOutStore;
	/** The only numbers a real transport may reach outside production. */
	testNumbers?: readonly string[];
	/** Region for national-format numbers. Without one only `+…` numbers are accepted. */
	defaultCountry?: CountryCode;
	/** Where the provider reports delivery status (the API's status webhook). */
	statusCallbackUrl?: string;
	logger?: Logger;
};

type Gated = { kind: "deliver"; to: string } | { kind: "skip"; reason: SkipReason };

/**
 * The one place a text or call is decided and sent: recipient normalisation, opt-outs,
 * the non-production test-number gate, the environment marker, and logging that never
 * carries a number or a body.
 *
 * The transport throws; the messenger turns that into a `Result`. A provider that says
 * the recipient opted out is recorded in the store and reported as a skip, so the next
 * send does not even try.
 */
export function createMessenger(options: MessengerOptions): Messenger {
	const log = options.logger ?? createLogger("telephony");
	const { transport } = options;
	const region = options.defaultCountry ? { defaultCountry: options.defaultCountry } : {};
	const testNumbers = new Set(
		(options.testNumbers ?? []).map((raw) => toE164(raw, region)).filter((phone) => phone !== null)
	);
	const callback = options.statusCallbackUrl ? { statusCallbackUrl: options.statusCallbackUrl } : {};

	async function gate(channel: Channel, rawTo: string): AsyncResult<Gated> {
		const to = toE164(rawTo, region);
		if (!to) return err(INVALID_RECIPIENT);
		const lookup = channel === "sms" ? await options.optOuts.isOptedOut(to) : ok(false);
		// Fail CLOSED: an unknown opt-out state is not permission to text someone.
		if (!lookup.success) return errWithDetail(OPT_OUT_LOOKUP_FAILED, lookup.error);
		const decision = decideDelivery({
			environment: options.environment,
			channel,
			recipient: to,
			optedOut: lookup.data,
			reachesPhones: transport.reachesPhones,
			testNumbers,
		});
		return ok(decision.kind === "deliver" ? { kind: "deliver", to } : decision);
	}

	function skipped(channel: Channel, reason: SkipReason): Delivery {
		log.info(`${channel} skipped`, { transport: transport.kind, reason });
		return { status: "skipped", reason };
	}

	function sent(channel: Channel, accepted: Accepted): Delivery {
		log.info(`${channel} sent`, { transport: transport.kind, providerId: accepted.providerId });
		return { status: "sent", providerId: accepted.providerId };
	}

	async function failed(channel: Channel, to: string, error: unknown, failure: string): AsyncResult<Delivery> {
		const detail = error instanceof Error ? error.message : String(error);
		if (error instanceof TelephonyRefusal && error.reason === "recipient-opted-out") {
			await options.optOuts.optOut(to);
			return ok(skipped(channel, "opted-out"));
		}
		if (error instanceof TelephonyRefusal && error.reason === "invalid-recipient") {
			log.warn(`${channel} refused: invalid recipient`, { transport: transport.kind, code: error.providerCode });
			return errWithDetail(INVALID_RECIPIENT, detail);
		}
		log.error(`${channel} failed`, { transport: transport.kind, cause: detail });
		return errWithDetail(failure, detail);
	}

	return {
		async sendSms(input) {
			const body = `${bodyPrefix(options.environment)}${input.body}`;
			if (body.length > MAX_SMS_LENGTH) return err(MESSAGE_TOO_LONG);
			const gated = await gate("sms", input.to);
			if (!gated.success) return gated;
			if (gated.data.kind === "skip") return ok(skipped("sms", gated.data.reason));
			const { to } = gated.data;
			try {
				return ok(sent("sms", await transport.sendSms({ from: options.from, to, body, ...callback })));
			} catch (error) {
				return failed("sms", to, error, SMS_SEND_FAILED);
			}
		},

		async startCall(input) {
			const gated = await gate("voice", input.to);
			if (!gated.success) return gated;
			if (gated.data.kind === "skip") return ok(skipped("voice", gated.data.reason));
			const { to } = gated.data;
			try {
				return ok(
					sent("voice", await transport.startCall({ from: options.from, to, twiml: input.twiml, ...callback }))
				);
			} catch (error) {
				return failed("voice", to, error, CALL_START_FAILED);
			}
		},
	};
}

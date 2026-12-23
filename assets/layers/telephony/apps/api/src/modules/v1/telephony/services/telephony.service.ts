import { createLogger } from "@__SCOPE__/logger";
import { toE164 } from "@__SCOPE__/phone/phone";
import { classifyInbound, type InboundIntent } from "@__SCOPE__/telephony/keywords";
import { verifyTwilioSignature } from "@__SCOPE__/telephony/signature";
import { emptyResponse, sayResponse } from "@__SCOPE__/telephony/twiml";
import {
	deliveryOutcome,
	inboundCallSchema,
	inboundSmsSchema,
	messageStatusSchema,
} from "@__SCOPE__/telephony/webhooks";
import type { z } from "zod";
import { BadRequestError, ForbiddenError, InternalError } from "@/errors";
import { publicWebhookUrl } from "@/modules/v1/telephony/services/telephony.pure";
import { getOptOutStore, getWebhookConfig } from "@/modules/v1/telephony/services/telephony.runtime";

const log = createLogger("telephony");

/** What a route hands over: the url it arrived on, Twilio's signature header and the raw form fields. */
export type TwilioWebhook = { url: string; signature: string | null; params: URLSearchParams };

/** Routes read bodies as raw text (`parse: "text"`): the signature covers the exact form fields. */
export function readTwilioWebhook(request: Request, body: unknown): TwilioWebhook {
	return {
		url: request.url,
		signature: request.headers.get("x-twilio-signature"),
		params: new URLSearchParams(typeof body === "string" ? body : ""),
	};
}

/** EXAMPLE greeting — replace it with the product's call flow (a menu, a forward, voicemail). */
export const INBOUND_CALL_GREETING = "Thanks for calling. This number does not take calls yet. Goodbye.";

/**
 * Twilio's webhooks. Every one is VERIFIED before it is parsed: without a valid signature
 * anyone could POST "STOP" for someone else's number or fake a delivery.
 *
 * Each returns TwiML. Logs carry sids, intents and statuses — never a number or a body.
 * Exported as one instance so a route test can `spyOn(telephonyService, …)`.
 */
export class TelephonyService {
	async inboundSms(webhook: TwilioWebhook): Promise<string> {
		const sms = await this.verified(webhook, inboundSmsSchema);
		const intent = classifyInbound({ body: sms.Body, optOutType: sms.OptOutType });
		await this.applyConsent(intent, sms.From);
		log.info("inbound sms", { messageSid: sms.MessageSid, intent });
		// EXAMPLE: hand a `message` intent to whoever reads replies — enqueue a job and keep
		// this handler fast. Twilio's built-in opt-out handling answers STOP/START/HELP itself.
		return emptyResponse();
	}

	async messageStatus(webhook: TwilioWebhook): Promise<string> {
		const update = await this.verified(webhook, messageStatusSchema);
		const outcome = deliveryOutcome(update.MessageStatus);
		const context = { messageSid: update.MessageSid, status: update.MessageStatus, errorCode: update.ErrorCode };
		if (outcome === "failed") log.warn("sms not delivered", context);
		else log.info("sms status", context);
		return emptyResponse();
	}

	async inboundCall(webhook: TwilioWebhook): Promise<string> {
		const call = await this.verified(webhook, inboundCallSchema);
		log.info("inbound call", { callSid: call.CallSid });
		return sayResponse(INBOUND_CALL_GREETING);
	}

	private async verified<S extends z.ZodType>(webhook: TwilioWebhook, schema: S): Promise<z.output<S>> {
		const config = getWebhookConfig();
		// Fail CLOSED: without the token and public url nothing proves a request came from Twilio.
		if (!config) throw new ForbiddenError("Twilio webhooks are not configured");
		const valid = await verifyTwilioSignature({
			authToken: config.authToken,
			url: publicWebhookUrl(config.baseUrl, webhook.url),
			params: webhook.params,
			signature: webhook.signature,
		});
		if (!valid) throw new ForbiddenError("Invalid Twilio signature");
		const parsed = schema.safeParse(Object.fromEntries(webhook.params));
		if (!parsed.success) throw new BadRequestError("Unexpected Twilio payload");
		return parsed.data;
	}

	private async applyConsent(intent: InboundIntent, rawFrom: string): Promise<void> {
		if (intent !== "opt-out" && intent !== "opt-in") return;
		const from = toE164(rawFrom);
		// A short code or an alphanumeric sender has no consent of its own to record.
		if (!from) return;
		const store = getOptOutStore();
		const saved = intent === "opt-out" ? await store.optOut(from) : await store.optIn(from);
		// A lost STOP is a compliance failure, so it is a loud 500, not a quiet log line.
		if (!saved.success) throw new InternalError(saved.error);
	}
}

export const telephonyService = new TelephonyService();

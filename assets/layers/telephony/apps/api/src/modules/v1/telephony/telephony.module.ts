import { TWIML_CONTENT_TYPE } from "@__SCOPE__/telephony/twiml";
import { Elysia } from "elysia";
import { TWILIO_WEBHOOK_PREFIX } from "@/modules/v1/telephony/services/telephony.pure";
import { readTwilioWebhook, telephonyService } from "@/modules/v1/telephony/services/telephony.service";
import { twimlResponse } from "@/modules/v1/telephony/telephony.schema";

/**
 * Twilio's webhooks. On the phone number: "A message comes in" → `/sms`, "A call comes
 * in" → `/voice`. Outbound texts and calls carry `/status` as their status callback.
 *
 * Bodies are read as raw text (`parse: "text"`) because the signature covers the exact
 * form fields. Hidden from the OpenAPI spec: only Twilio calls these, never a client.
 *
 * There is deliberately NO "send a text" route. An unauthenticated one is an open relay
 * that bills you for toll fraud; app code sends through `getMessenger()`.
 */
export const telephonyModule = new Elysia({ name: "telephony", prefix: TWILIO_WEBHOOK_PREFIX, tags: ["Telephony"] })
	.post(
		"/sms",
		async ({ body, request, set }) => {
			const twiml = await telephonyService.inboundSms(readTwilioWebhook(request, body));
			set.headers["content-type"] = TWIML_CONTENT_TYPE;
			return twiml;
		},
		{ parse: "text", response: twimlResponse, detail: { summary: "Twilio: inbound text", hide: true } }
	)
	.post(
		"/status",
		async ({ body, request, set }) => {
			const twiml = await telephonyService.messageStatus(readTwilioWebhook(request, body));
			set.headers["content-type"] = TWIML_CONTENT_TYPE;
			return twiml;
		},
		{ parse: "text", response: twimlResponse, detail: { summary: "Twilio: delivery status", hide: true } }
	)
	.post(
		"/voice",
		async ({ body, request, set }) => {
			const twiml = await telephonyService.inboundCall(readTwilioWebhook(request, body));
			set.headers["content-type"] = TWIML_CONTENT_TYPE;
			return twiml;
		},
		{ parse: "text", response: twimlResponse, detail: { summary: "Twilio: inbound call", hide: true } }
	);

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { signTwilioRequest } from "@__SCOPE__/telephony/signature";
import { createApp } from "@/app";
import { resetEnvCache } from "@/lib/env";
import { getOptOutStore, resetTelephonyRuntime } from "@/modules/v1/telephony/services/telephony.runtime";
import { INBOUND_CALL_GREETING } from "@/modules/v1/telephony/services/telephony.service";

const PUBLIC_BASE = "https://api.example.com";
const AUTH_TOKEN = "test-auth-token";
const CUSTOMER = "+14155552671";
const OUR_NUMBER = "+14155550100";
const ENV_KEYS = ["TWILIO_AUTH_TOKEN", "TELEPHONY_WEBHOOK_BASE_URL"] as const;

function configure(values: Partial<Record<(typeof ENV_KEYS)[number], string>>): void {
	for (const key of ENV_KEYS) delete Bun.env[key];
	Object.assign(Bun.env, values);
	resetEnvCache();
	resetTelephonyRuntime();
}

/** A webhook as Twilio sends it: signed over the PUBLIC url, delivered to the internal one. */
async function twilio(path: string, fields: Record<string, string>, options: { token?: string | null } = {}) {
	const params = new URLSearchParams(fields);
	const token = options.token === undefined ? AUTH_TOKEN : options.token;
	const headers: Record<string, string> = { "content-type": "application/x-www-form-urlencoded" };
	if (token) {
		const url = `${PUBLIC_BASE}/api/v1/telephony/twilio${path}`;
		headers["x-twilio-signature"] = await signTwilioRequest({ authToken: token, url, params });
	}
	return createApp().handle(
		new Request(`http://localhost/api/v1/telephony/twilio${path}`, { method: "POST", headers, body: params })
	);
}

const inbound = (body: string) => ({
	MessageSid: "SM1",
	AccountSid: "AC1",
	From: CUSTOMER,
	To: OUR_NUMBER,
	Body: body,
});

beforeEach(() => configure({ TWILIO_AUTH_TOKEN: AUTH_TOKEN, TELEPHONY_WEBHOOK_BASE_URL: PUBLIC_BASE }));
afterEach(() => configure({}));

describe("telephony webhooks", () => {
	test("STOP records an opt-out and answers empty TwiML; START reverses it", async () => {
		const stopped = await twilio("/sms", inbound("Stop"));
		expect(stopped.status).toBe(200);
		expect(stopped.headers.get("content-type")).toStartWith("text/xml");
		expect(await stopped.text()).toBe('<?xml version="1.0" encoding="UTF-8"?><Response></Response>');
		expect(await getOptOutStore().isOptedOut(CUSTOMER)).toMatchObject({ data: true });

		await twilio("/sms", inbound("START"));
		expect(await getOptOutStore().isOptedOut(CUSTOMER)).toMatchObject({ data: false });
	});

	test("an ordinary reply changes no consent", async () => {
		expect((await twilio("/sms", inbound("See you at 5"))).status).toBe(200);
		expect(await getOptOutStore().isOptedOut(CUSTOMER)).toMatchObject({ data: false });
	});

	test("an unsigned or mis-signed request is a 403 and changes nothing", async () => {
		for (const token of [null, "someone-elses-token"]) {
			const response = await twilio("/sms", inbound("STOP"), { token });
			expect(response.status).toBe(403);
			expect(await response.json()).toEqual({ error: "FORBIDDEN", message: "Invalid Twilio signature" });
		}
		expect(await getOptOutStore().isOptedOut(CUSTOMER)).toMatchObject({ data: false });
	});

	test("every webhook is refused until verification is configured", async () => {
		configure({ TWILIO_AUTH_TOKEN: AUTH_TOKEN });
		const response = await twilio("/sms", inbound("STOP"));
		expect(response.status).toBe(403);
		expect(await response.json()).toMatchObject({ message: "Twilio webhooks are not configured" });
	});

	test("a signed payload missing what the app reads is a 400", async () => {
		const response = await twilio("/sms", { MessageSid: "SM1", Body: "STOP" });
		expect(response.status).toBe(400);
	});

	test("a delivery status is acknowledged", async () => {
		const response = await twilio("/status", { MessageSid: "SM1", MessageStatus: "undelivered", ErrorCode: "30003" });
		expect(response.status).toBe(200);
		expect(await response.text()).toContain("<Response></Response>");
	});

	test("an inbound call hears the greeting, then the line hangs up", async () => {
		const response = await twilio("/voice", { CallSid: "CA1", From: CUSTOMER, To: OUR_NUMBER, CallStatus: "ringing" });
		expect(response.status).toBe(200);
		const twiml = await response.text();
		expect(twiml).toContain(`<Say>${INBOUND_CALL_GREETING}</Say><Hangup/>`);
	});
});

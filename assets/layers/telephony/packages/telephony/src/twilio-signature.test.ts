import { describe, expect, test } from "bun:test";
import { signedPayload, signTwilioRequest, verifyTwilioSignature } from "./twilio-signature";

const AUTH_TOKEN = "test-auth-token";
const WEBHOOK_URL = "https://api.example.com/api/v1/telephony/twilio/sms?tenant=acme";
// Insertion order is NOT key order: the signature must sort.
const params = new URLSearchParams({
	To: "+14155550100",
	From: "+14155552671",
	Body: "STOP",
	MessageSid: "SM123",
	AccountSid: "AC123",
});
/** Computed independently: printf '%s' "$(payload)" | openssl dgst -sha1 -hmac test-auth-token -binary | base64 */
const OPENSSL_SIGNATURE = "S0W2qwLiF6r3CAbvkB20ndUUqxQ=";

describe("twilio signature", () => {
	test("signs url + sorted key/value pairs", () => {
		expect(signedPayload(WEBHOOK_URL, params)).toBe(
			`${WEBHOOK_URL}AccountSidAC123BodySTOPFrom+14155552671MessageSidSM123To+14155550100`
		);
	});

	test("matches a signature computed by another implementation", async () => {
		expect(await signTwilioRequest({ authToken: AUTH_TOKEN, url: WEBHOOK_URL, params })).toBe(OPENSSL_SIGNATURE);
		expect(
			await verifyTwilioSignature({ authToken: AUTH_TOKEN, url: WEBHOOK_URL, params, signature: OPENSSL_SIGNATURE })
		).toBe(true);
	});

	test("rejects a missing, malformed or forged signature", async () => {
		for (const signature of [undefined, null, "", "not base64!!", "AAAAAAAAAAAAAAAAAAAAAAAAAAA="]) {
			expect(await verifyTwilioSignature({ authToken: AUTH_TOKEN, url: WEBHOOK_URL, params, signature })).toBe(false);
		}
	});

	test("rejects a valid signature over a different url, field or token", async () => {
		const ok = { authToken: AUTH_TOKEN, url: WEBHOOK_URL, params, signature: OPENSSL_SIGNATURE };
		const tampered = new URLSearchParams(params);
		tampered.set("From", "+14155550000");
		expect(
			await verifyTwilioSignature({ ...ok, url: "http://internal:3000/api/v1/telephony/twilio/sms?tenant=acme" })
		).toBe(false);
		expect(await verifyTwilioSignature({ ...ok, params: tampered })).toBe(false);
		expect(await verifyTwilioSignature({ ...ok, authToken: "another-token" })).toBe(false);
	});
});

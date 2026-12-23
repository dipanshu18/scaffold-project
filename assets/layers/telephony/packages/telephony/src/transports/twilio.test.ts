import { describe, expect, test } from "bun:test";
import { TelephonyRefusal } from "../refusal";
import { createTwilioTransport, type TwilioFetch } from "./twilio";

type Scripted = { status: number; json?: unknown } | "network-error";

function fakeFetch(...script: Scripted[]) {
	const requests: { url: string; method: string; authorization: string | null; form: Record<string, string> }[] = [];
	const fetch: TwilioFetch = async (request) => {
		requests.push({
			url: request.url,
			method: request.method,
			authorization: request.headers.get("authorization"),
			form: Object.fromEntries(new URLSearchParams(await request.text())),
		});
		const next = script.shift();
		if (!next || next === "network-error") throw new TypeError("fetch failed");
		return new Response(next.json === undefined ? "" : JSON.stringify(next.json), { status: next.status });
	};
	return { fetch, requests };
}

const sms = { from: "+14155550100", to: "+14155552671", body: "Your code is 123456" };

describe("twilio transport", () => {
	test("creates a message with basic auth and form fields, returning the sid", async () => {
		const fake = fakeFetch({ status: 201, json: { sid: "SM123", status: "queued" } });
		const transport = createTwilioTransport({ accountSid: "AC1", authToken: "tok", fetch: fake.fetch });

		expect(await transport.sendSms({ ...sms, statusCallbackUrl: "https://api.example.com/status" })).toEqual({
			providerId: "SM123",
		});
		expect(fake.requests).toEqual([
			{
				url: "https://api.twilio.com/2010-04-01/Accounts/AC1/Messages.json",
				method: "POST",
				authorization: `Basic ${btoa("AC1:tok")}`,
				form: {
					To: "+14155552671",
					From: "+14155550100",
					Body: "Your code is 123456",
					StatusCallback: "https://api.example.com/status",
				},
			},
		]);
	});

	test("starts a call with inline TwiML and omits unset fields", async () => {
		const fake = fakeFetch({ status: 201, json: { sid: "CA9" } });
		const transport = createTwilioTransport({ accountSid: "AC1", authToken: "tok", fetch: fake.fetch });
		expect(await transport.startCall({ from: sms.from, to: sms.to, twiml: "<Response/>" })).toEqual({
			providerId: "CA9",
		});
		expect(fake.requests[0]?.url).toEndWith("/Calls.json");
		expect(fake.requests[0]?.form).toEqual({ To: sms.to, From: sms.from, Twiml: "<Response/>" });
	});

	test("maps the error codes the messenger acts on", async () => {
		const cases = [
			[21610, "recipient-opted-out"],
			[21211, "invalid-recipient"],
			[20003, "other"],
		] as const;
		for (const [code, reason] of cases) {
			const fake = fakeFetch({ status: 400, json: { code, message: "nope", status: 400 } });
			const transport = createTwilioTransport({ accountSid: "AC1", authToken: "tok", fetch: fake.fetch });
			const failure = await transport.sendSms(sms).catch((error: unknown) => error);
			expect(failure).toBeInstanceOf(TelephonyRefusal);
			expect(failure).toMatchObject({ reason, providerCode: String(code) });
		}
	});

	test("a write is never retried: one network error is one request and a rejection", async () => {
		const fake = fakeFetch("network-error", { status: 201, json: { sid: "SM2" } });
		const transport = createTwilioTransport({ accountSid: "AC1", authToken: "tok", fetch: fake.fetch });
		await expect(transport.sendSms(sms)).rejects.toThrow(/fetch failed/);
		expect(fake.requests).toHaveLength(1);
	});

	test("a 2xx without a sid is a failure, not a fake success", async () => {
		const fake = fakeFetch({ status: 200, json: {} });
		const transport = createTwilioTransport({ accountSid: "AC1", authToken: "tok", fetch: fake.fetch });
		await expect(transport.sendSms(sms)).rejects.toThrow(/no sid/);
	});
});

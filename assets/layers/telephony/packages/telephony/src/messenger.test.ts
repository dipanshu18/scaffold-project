import { describe, expect, test } from "bun:test";
import { type LogLine, setLogSink } from "@__SCOPE__/logger";
import { err } from "@__SCOPE__/types/result";
import {
	CALL_START_FAILED,
	createMessenger,
	INVALID_RECIPIENT,
	MAX_SMS_LENGTH,
	MESSAGE_TOO_LONG,
	type MessengerOptions,
	OPT_OUT_LOOKUP_FAILED,
	SMS_SEND_FAILED,
} from "./messenger";
import { createMemoryOptOutStore } from "./opt-outs";
import { TelephonyRefusal } from "./refusal";
import { createMemoryTransport } from "./transports/memory";
import { sayResponse } from "./twiml.pure";

const FROM = "+14155550100";
const CUSTOMER = "+14155552671";
const TESTER = "+14155550199";

function setup(overrides: Partial<MessengerOptions> = {}) {
	const transport = createMemoryTransport();
	const optOuts = createMemoryOptOutStore({ environment: undefined });
	const messenger = createMessenger({ transport, optOuts, from: FROM, environment: "production", ...overrides });
	return { transport, optOuts, messenger };
}

async function captureLogs<T>(run: () => Promise<T>): Promise<{ result: T; lines: LogLine[] }> {
	const lines: LogLine[] = [];
	setLogSink((line) => lines.push(line));
	try {
		return { result: await run(), lines };
	} finally {
		setLogSink(undefined);
	}
}

describe("createMessenger — texts", () => {
	test("normalises the recipient and sends from the configured number", async () => {
		const { transport, messenger } = setup({ defaultCountry: "US", statusCallbackUrl: "https://api.example.com/s" });
		expect(await messenger.sendSms({ to: "(415) 555-2671", body: "Your code is 123456" })).toEqual({
			success: true,
			data: { status: "sent", providerId: "SM-memory-1" },
		});
		expect(transport.sms).toEqual([
			{ from: FROM, to: CUSTOMER, body: "Your code is 123456", statusCallbackUrl: "https://api.example.com/s" },
		]);
	});

	test("marks non-production bodies", async () => {
		const { transport, messenger } = setup({ environment: "staging", testNumbers: [TESTER] });
		await messenger.sendSms({ to: TESTER, body: "Hi" });
		expect(transport.sms[0]?.body).toBe("[STAGING] Hi");
	});

	test("never texts an opted-out number", async () => {
		const { transport, optOuts, messenger } = setup();
		await optOuts.optOut(CUSTOMER);
		expect(await messenger.sendSms({ to: CUSTOMER, body: "Hi" })).toEqual({
			success: true,
			data: { status: "skipped", reason: "opted-out" },
		});
		expect(transport.sms).toHaveLength(0);
	});

	test("outside production a real transport reaches only the test numbers", async () => {
		const { transport, messenger } = setup({ environment: "staging", testNumbers: ["+1 415 555 0199"] });
		expect(await messenger.sendSms({ to: CUSTOMER, body: "Hi" })).toMatchObject({
			data: { status: "skipped", reason: "not-a-test-number" },
		});
		expect(await messenger.sendSms({ to: TESTER, body: "Hi" })).toMatchObject({ data: { status: "sent" } });
		expect(transport.sms.map((message) => message.to)).toEqual([TESTER]);
	});

	test("an inert transport is not gated, so local logs show every text", async () => {
		const transport = createMemoryTransport({ reachesPhones: false });
		const { messenger } = setup({ transport, environment: undefined });
		expect(await messenger.sendSms({ to: CUSTOMER, body: "Hi" })).toMatchObject({ data: { status: "sent" } });
	});

	test("refuses an unreadable number and an over-long body before touching the provider", async () => {
		const { transport, messenger } = setup();
		expect(await messenger.sendSms({ to: "555-2671", body: "Hi" })).toMatchObject({ error: INVALID_RECIPIENT });
		expect(await messenger.sendSms({ to: CUSTOMER, body: "x".repeat(MAX_SMS_LENGTH + 1) })).toMatchObject({
			error: MESSAGE_TOO_LONG,
		});
		expect(transport.sms).toHaveLength(0);
	});

	test("fails closed when the opt-out store cannot answer", async () => {
		const { transport, optOuts, messenger } = setup();
		optOuts.isOptedOut = async () => err("connection refused");
		const result = await messenger.sendSms({ to: CUSTOMER, body: "Hi" });
		expect(result).toMatchObject({ success: false, error: OPT_OUT_LOOKUP_FAILED });
		expect(transport.sms).toHaveLength(0);
	});

	test("a provider opt-out refusal is recorded, so the next send does not try", async () => {
		const { transport, optOuts, messenger } = setup();
		transport.failNext(new TelephonyRefusal("unsubscribed", "recipient-opted-out", "21610"));
		expect(await messenger.sendSms({ to: CUSTOMER, body: "Hi" })).toMatchObject({
			data: { status: "skipped", reason: "opted-out" },
		});
		expect(await optOuts.isOptedOut(CUSTOMER)).toMatchObject({ data: true });
	});

	test("a provider failure is a Result with the cause in detail, and the log carries no number or body", async () => {
		const { transport, messenger } = setup();
		transport.failNext(new Error("Twilio refused the request (20003): Authenticate"));
		const { result, lines } = await captureLogs(() => messenger.sendSms({ to: CUSTOMER, body: "Code 123456" }));
		expect(result.success).toBe(false);
		if (result.success) return;
		expect(result.error).toBe(SMS_SEND_FAILED);
		expect(result.detail).toContain("Authenticate");
		expect(lines).toHaveLength(1);
		expect(JSON.stringify(lines)).not.toContain(CUSTOMER);
		expect(JSON.stringify(lines)).not.toContain("123456");
	});
});

describe("createMessenger — calls", () => {
	test("places a call with the given TwiML", async () => {
		const { transport, messenger } = setup();
		const twiml = sayResponse("Your appointment is tomorrow at 9.");
		expect(await messenger.startCall({ to: CUSTOMER, twiml })).toMatchObject({
			data: { status: "sent", providerId: "CA-memory-1" },
		});
		expect(transport.calls).toEqual([{ from: FROM, to: CUSTOMER, twiml }]);
	});

	test("an SMS opt-out does not block a call, but the test-number gate does", async () => {
		const { optOuts, messenger } = setup();
		await optOuts.optOut(CUSTOMER);
		expect(await messenger.startCall({ to: CUSTOMER, twiml: "<Response/>" })).toMatchObject({
			data: { status: "sent" },
		});

		const staging = setup({ environment: "staging" });
		expect(await staging.messenger.startCall({ to: CUSTOMER, twiml: "<Response/>" })).toMatchObject({
			data: { status: "skipped", reason: "not-a-test-number" },
		});
	});

	test("a failed call is a Result", async () => {
		const { transport, messenger } = setup();
		transport.failNext(new Error("timeout"));
		expect(await messenger.startCall({ to: CUSTOMER, twiml: "<Response/>" })).toMatchObject({
			success: false,
			error: CALL_START_FAILED,
		});
	});
});

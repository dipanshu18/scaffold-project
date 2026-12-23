import { describe, expect, test } from "bun:test";
import { deliveryOutcome, inboundSmsSchema, messageStatusSchema } from "./webhooks.pure";

describe("webhook payloads", () => {
	test("an inbound text keeps what the app reads and ignores Twilio's other fields", () => {
		const parsed = inboundSmsSchema.parse({
			MessageSid: "SM1",
			From: "+14155552671",
			To: "+14155550100",
			Body: "STOP",
			OptOutType: "STOP",
			NumMedia: "0",
			ApiVersion: "2010-04-01",
		});
		expect(parsed).toEqual({
			MessageSid: "SM1",
			From: "+14155552671",
			To: "+14155550100",
			Body: "STOP",
			OptOutType: "STOP",
		});
	});

	test("a payload missing the sender is refused", () => {
		expect(inboundSmsSchema.safeParse({ MessageSid: "SM1", To: "+1", Body: "hi" }).success).toBe(false);
	});

	test("a status Twilio adds later still parses", () => {
		expect(messageStatusSchema.parse({ MessageSid: "SM1", MessageStatus: "partially_delivered" }).MessageStatus).toBe(
			"partially_delivered"
		);
	});

	test("maps statuses to outcomes", () => {
		expect(deliveryOutcome("delivered")).toBe("delivered");
		expect(deliveryOutcome("undelivered")).toBe("failed");
		expect(deliveryOutcome("FAILED")).toBe("failed");
		for (const status of ["queued", "sending", "sent", "something-new"]) {
			expect(deliveryOutcome(status)).toBe("pending");
		}
	});
});

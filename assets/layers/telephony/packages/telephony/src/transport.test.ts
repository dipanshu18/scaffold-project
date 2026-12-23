import { describe, expect, test } from "bun:test";
import { createTransport } from "./transport";

describe("createTransport", () => {
	test("picks the transport the environment allows", () => {
		const local = createTransport({ environment: undefined, accountSid: undefined, authToken: undefined });
		expect(local.success && local.data.kind).toBe("console");
		expect(local.success && local.data.reachesPhones).toBe(false);

		const keyed = createTransport({ environment: "production", accountSid: "AC1", authToken: "tok" });
		expect(keyed.success && keyed.data.kind).toBe("twilio");
		expect(keyed.success && keyed.data.reachesPhones).toBe(true);
	});

	test("a deployed environment without credentials is an error, not a console fallback", () => {
		const result = createTransport({ environment: "staging", accountSid: "", authToken: "" });
		expect(result).toMatchObject({ success: false, error: expect.stringContaining("TWILIO_ACCOUNT_SID") });
	});
});

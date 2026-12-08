import { describe, expect, test } from "bun:test";
import { createTransport } from "./transport";

describe("createTransport", () => {
	test("picks the transport the environment allows", () => {
		const local = createTransport({ environment: undefined, resendApiKey: undefined });
		expect(local.success && local.data.kind).toBe("console");
		const keyed = createTransport({ environment: "production", resendApiKey: "re_live" });
		expect(keyed.success && keyed.data.kind).toBe("resend");
	});

	test("a deployed environment without a key is an error, not a console fallback", () => {
		const result = createTransport({ environment: "staging", resendApiKey: "" });
		expect(result).toMatchObject({ success: false, error: expect.stringContaining("RESEND_API_KEY") });
	});
});

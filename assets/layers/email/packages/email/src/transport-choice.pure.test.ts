import { describe, expect, test } from "bun:test";
import { chooseTransport } from "./transport-choice.pure";

describe("chooseTransport", () => {
	test("a key always selects Resend, locally too", () => {
		expect(chooseTransport({ environment: undefined, resendApiKey: "re_123" })).toEqual({
			kind: "resend",
			apiKey: "re_123",
		});
		expect(chooseTransport({ environment: "production", resendApiKey: " re_123 " })).toEqual({
			kind: "resend",
			apiKey: "re_123",
		});
	});

	test("no key prints locally", () => {
		expect(chooseTransport({ environment: "", resendApiKey: "" })).toEqual({ kind: "console" });
		expect(chooseTransport({ environment: "development", resendApiKey: undefined })).toEqual({ kind: "console" });
	});

	test("no key anywhere else is a misconfiguration, never the console", () => {
		for (const environment of ["production", "staging", "preview-pr-7"]) {
			const choice = chooseTransport({ environment, resendApiKey: "  " });
			expect(choice.kind).toBe("misconfigured");
		}
	});
});

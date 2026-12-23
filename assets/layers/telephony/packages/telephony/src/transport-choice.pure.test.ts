import { describe, expect, test } from "bun:test";
import { chooseTransport } from "./transport-choice.pure";

describe("chooseTransport", () => {
	test("both credentials select Twilio, locally too", () => {
		expect(chooseTransport({ environment: undefined, accountSid: "AC1", authToken: "tok" })).toEqual({
			kind: "twilio",
			accountSid: "AC1",
			authToken: "tok",
		});
		expect(chooseTransport({ environment: "production", accountSid: " AC1 ", authToken: " tok " }).kind).toBe("twilio");
	});

	test("no credentials print locally", () => {
		expect(chooseTransport({ environment: "", accountSid: "", authToken: undefined })).toEqual({ kind: "console" });
		expect(chooseTransport({ environment: "development", accountSid: null, authToken: null })).toEqual({
			kind: "console",
		});
	});

	test("half a configuration is a mistake everywhere", () => {
		for (const environment of [undefined, "production"]) {
			expect(chooseTransport({ environment, accountSid: "AC1", authToken: "" }).kind).toBe("misconfigured");
			expect(chooseTransport({ environment, accountSid: "", authToken: "tok" }).kind).toBe("misconfigured");
		}
	});

	test("no credentials anywhere else is a misconfiguration, never the console", () => {
		for (const environment of ["production", "staging", "preview-pr-7"]) {
			expect(chooseTransport({ environment, accountSid: "  ", authToken: undefined }).kind).toBe("misconfigured");
		}
	});
});

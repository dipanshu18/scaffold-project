import { describe, expect, test } from "bun:test";
import { type LogLine, setLogSink } from "@__SCOPE__/logger";
import { createConsoleTransport } from "./console";

describe("console transport", () => {
	test("logs the body locally, so a code is readable without a phone", async () => {
		const lines: LogLine[] = [];
		setLogSink((line) => lines.push(line));
		try {
			const sent = await createConsoleTransport({ environment: undefined }).sendSms({
				from: "+14155550100",
				to: "+14155552671",
				body: "Code 123456",
			});
			expect(sent.providerId).toStartWith("console-");
			expect(lines).toHaveLength(1);
			expect(lines[0]).toMatchObject({ logger: "telephony", to: "+14155552671", body: "Code 123456" });
		} finally {
			setLogSink(undefined);
		}
	});

	test("refuses to exist outside a local environment", () => {
		for (const environment of ["production", "staging", "preview"]) {
			expect(() => createConsoleTransport({ environment })).toThrow(/local-only/);
		}
	});
});

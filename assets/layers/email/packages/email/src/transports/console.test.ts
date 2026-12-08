import { describe, expect, test } from "bun:test";
import { type LogLine, setLogSink } from "@__SCOPE__/logger";
import { createConsoleTransport } from "./console";

const message = { from: "App <noreply@example.com>", to: ["a@example.com"], subject: "Hi", html: "<p>Hi</p>", text: "Code 123456" };

describe("console transport", () => {
	test("logs the text body locally, so a code is readable without an inbox", async () => {
		const lines: LogLine[] = [];
		setLogSink((line) => lines.push(line));
		try {
			await createConsoleTransport({ environment: undefined }).send(message);
			expect(lines).toHaveLength(1);
			expect(lines[0]).toMatchObject({ logger: "email", subject: "Hi", text: "Code 123456" });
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

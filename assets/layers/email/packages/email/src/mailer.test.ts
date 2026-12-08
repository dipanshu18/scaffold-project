import { describe, expect, test } from "bun:test";
import type { Logger, LogContext } from "@__SCOPE__/logger";
import { EMAIL_SEND_FAILED, createMailer } from "./mailer";
import { createMemoryTransport } from "./transports/memory";

function fakeLogger() {
	const lines: { level: string; message: string; context?: LogContext }[] = [];
	const noop = (): void => undefined;
	const logger: Logger = {
		debug: noop,
		info: (message, context) => void lines.push({ level: "info", message, context }),
		warn: (message, context) => void lines.push({ level: "warn", message, context }),
		error: (message, context) => void lines.push({ level: "error", message, context }),
	};
	return { logger, lines };
}

const email = {
	to: "ada@example.com",
	subject: "Your sign-in code",
	html: "<p>123456</p>",
	text: "123456",
};

describe("createMailer", () => {
	test("assembles the sender, recipients and body", async () => {
		const transport = createMemoryTransport();
		const mailer = createMailer({ transport, from: "Acme <no-reply@acme.example>", environment: "production" });

		expect(await mailer.send(email)).toEqual({ success: true, data: undefined });
		expect(transport.sent[0]).toEqual({
			from: "Acme <no-reply@acme.example>",
			to: ["ada@example.com"],
			subject: "Your sign-in code",
			html: "<p>123456</p>",
			text: "123456",
		});
	});

	test("marks non-production subjects so a mislabelled deploy cannot impersonate production", async () => {
		const staging = createMemoryTransport();
		await createMailer({ transport: staging, from: "a@b.c", environment: "staging" }).send(email);
		expect(staging.sent[0]?.subject).toBe("[STAGING] Your sign-in code");

		const dev = createMemoryTransport();
		await createMailer({ transport: dev, from: "a@b.c", environment: "development" }).send(email);
		expect(dev.sent[0]?.subject).toBe("[DEV] Your sign-in code");
	});

	test("a caller may override the sender and pass several recipients", async () => {
		const transport = createMemoryTransport();
		const mailer = createMailer({ transport, from: "a@b.c", environment: "production" });
		await mailer.send({ ...email, to: ["one@example.com", "two@example.com"], from: "Ada <ada@acme.example>", replyTo: "ada@acme.example" });
		expect(transport.sent[0]).toMatchObject({
			from: "Ada <ada@acme.example>",
			to: ["one@example.com", "two@example.com"],
			replyTo: "ada@acme.example",
		});
	});

	test("a provider refusal is a Result with the cause in detail and a logged error", async () => {
		const transport = createMemoryTransport();
		const { logger, lines } = fakeLogger();
		transport.failNext(new Error("Resend refused the message: sandbox recipient"));
		const mailer = createMailer({ transport, from: "a@b.c", environment: "production", logger });

		const result = await mailer.send(email);
		expect(result.success).toBe(false);
		if (result.success) return;
		expect(result.error).toBe(EMAIL_SEND_FAILED);
		expect(result.detail).toContain("sandbox recipient");
		expect(lines[0]).toMatchObject({ level: "error", message: "email send failed" });
		expect(JSON.stringify(lines[0]?.context)).not.toContain("ada@example.com");
	});
});

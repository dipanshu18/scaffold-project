import type { Logger } from "@__SCOPE__/logger";
import { err, ok, type Result } from "@__SCOPE__/types/result";
import { chooseTransport } from "./transport-choice.pure";
import { createConsoleTransport } from "./transports/console";
import { createResendTransport } from "./transports/resend";

/** A rendered message, ready for any transport. Both bodies are always present. */
export type EmailMessage = {
	from: string;
	to: readonly string[];
	subject: string;
	html: string;
	text: string;
	replyTo?: string;
};

export type TransportKind = "resend" | "console" | "memory";

/**
 * Delivers one message. `send` THROWS on failure — the transport is the edge that talks
 * to the provider — and the mailer turns that into a `Result`, so nothing above the
 * mailer ever sees an exception.
 */
export type EmailTransport = {
	readonly kind: TransportKind;
	send(message: EmailMessage): Promise<void>;
};

/**
 * The composition helper an app calls once at boot. A misconfiguration comes back as
 * an error RESULT for the app to throw at its edge (so the deploy fails its health
 * check), never as a silent downgrade to printing mail.
 */
export function createTransport(input: {
	environment: string | undefined;
	resendApiKey: string | undefined;
	logger?: Logger;
}): Result<EmailTransport> {
	const choice = chooseTransport(input);
	switch (choice.kind) {
		case "resend":
			return ok(createResendTransport({ apiKey: choice.apiKey }));
		case "console":
			return ok(createConsoleTransport({ environment: input.environment, logger: input.logger }));
		case "misconfigured":
			return err(choice.reason);
		default:
			return assertNever(choice);
	}
}

function assertNever(value: never): never {
	throw new Error(`Unhandled transport choice: ${JSON.stringify(value)}`);
}

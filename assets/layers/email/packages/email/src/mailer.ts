import { createLogger, type Logger } from "@__SCOPE__/logger";
import { errWithDetail, ok, type Result } from "@__SCOPE__/types/result";
import { subjectPrefix } from "./environment.pure";
import type { EmailMessage, EmailTransport } from "./transport";

export const EMAIL_SEND_FAILED = "Email could not be sent";

/** What a caller describes; the mailer supplies the sender and the environment marker. */
export type OutgoingEmail = {
	readonly to: string | readonly string[];
	readonly subject: string;
	readonly html: string;
	readonly text: string;
	readonly replyTo?: string;
	/** Overrides the mailer's default sender (an invite from a person, for instance). */
	readonly from?: string;
};

export type Mailer = {
	/** `Result`, never a throw: a caller decides whether failed mail fails the request. */
	send(email: OutgoingEmail): Promise<Result<void>>;
};

export type MailerOptions = {
	transport: EmailTransport;
	/** The default sender, e.g. `"Acme <no-reply@acme.example>"`. */
	from: string;
	/** `DEPLOYMENT_ENVIRONMENT`; decides the subject prefix that marks non-production mail. */
	environment: string | null | undefined;
	logger?: Logger;
};

/**
 * The one place a message is assembled: sender, recipient normalisation, and the
 * environment marker on the subject. The marker is applied AT SEND TIME, so a message
 * that waited in a queue across a deploy is labelled by whichever environment actually
 * delivers it.
 *
 * The transport throws; the mailer turns that into `err(EMAIL_SEND_FAILED)` with the
 * provider's reason in `detail` (logs only).
 */
export function createMailer({ transport, from, environment, logger }: MailerOptions): Mailer {
	const log = logger ?? createLogger("email");
	return {
		async send(email) {
			const recipients = Array.isArray(email.to) ? [...email.to] : [email.to as string];
			const message: EmailMessage = {
				from: email.from ?? from,
				to: recipients,
				subject: `${subjectPrefix(environment)}${email.subject}`,
				html: email.html,
				text: email.text,
				...(email.replyTo === undefined ? {} : { replyTo: email.replyTo }),
			};
			try {
				await transport.send(message);
				// Counts and the transport kind only: a recipient address and a subject are personal data.
				log.info("email sent", { transport: transport.kind, recipients: recipients.length });
				return ok(undefined);
			} catch (error) {
				const detail = error instanceof Error ? error.message : String(error);
				log.error("email send failed", { transport: transport.kind, recipients: recipients.length, cause: detail });
				return errWithDetail(EMAIL_SEND_FAILED, detail);
			}
		},
	};
}

import { createLogger, type Logger } from "@__SCOPE__/logger";
import { isLocalEnvironment } from "../environment.pure";
import type { EmailTransport } from "../transport";

/**
 * LOCAL ONLY: logs the message instead of sending it, so a sign-in code is readable
 * from the server output without an inbox. The text body is logged on purpose — that
 * is the whole point — which is exactly why this transport refuses to be constructed
 * anywhere but a local environment. `chooseTransport` never picks it elsewhere; this
 * check is the second lock, for a caller that skips the chooser.
 */
export function createConsoleTransport(options: { environment: string | undefined; logger?: Logger }): EmailTransport {
	if (!isLocalEnvironment(options.environment)) {
		throw new Error(
			`The console email transport is local-only (DEPLOYMENT_ENVIRONMENT="${options.environment}"). Set RESEND_API_KEY.`
		);
	}
	const log = options.logger ?? createLogger("email");
	return {
		kind: "console",
		send: async (message) => {
			log.info("email not sent: console transport (local only)", {
				to: message.to,
				subject: message.subject,
				text: message.text,
			});
		},
	};
}

import { createLogger, type Logger } from "@__SCOPE__/logger";
import { isLocalEnvironment } from "../environment.pure";
import type { TelephonyTransport } from "../transport";

/**
 * LOCAL ONLY: logs the text or call instead of sending it, so a sign-in code is readable
 * from the server output without a phone. The number and body are logged on purpose —
 * that is the whole point — which is exactly why this transport refuses to be
 * constructed anywhere but a local environment. `chooseTransport` never picks it
 * elsewhere; this check is the second lock, for a caller that skips the chooser.
 */
export function createConsoleTransport(options: {
	environment: string | undefined;
	logger?: Logger;
}): TelephonyTransport {
	if (!isLocalEnvironment(options.environment)) {
		throw new Error(
			`The console telephony transport is local-only (DEPLOYMENT_ENVIRONMENT="${options.environment}"). Set the Twilio credentials.`
		);
	}
	const log = options.logger ?? createLogger("telephony");
	return {
		kind: "console",
		reachesPhones: false,
		sendSms: async (message) => {
			log.info("sms not sent: console transport (local only)", { to: message.to, body: message.body });
			return { providerId: `console-${crypto.randomUUID()}` };
		},
		startCall: async (call) => {
			log.info("call not placed: console transport (local only)", { to: call.to, twiml: call.twiml });
			return { providerId: `console-${crypto.randomUUID()}` };
		},
	};
}

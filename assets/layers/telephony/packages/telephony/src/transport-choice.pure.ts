import { isLocalEnvironment } from "./environment.pure";

/**
 * Which transport this process sends through. A discriminated union rather than a
 * boolean, because "misconfigured" is a real outcome the app must turn into a boot
 * failure — never a silent fallback to printing texts.
 *
 * - Both credentials always select Twilio, locally too (to test real delivery from a
 *   laptop — the delivery gate still limits it to the test numbers).
 * - Exactly one credential is a mistake everywhere: half a configuration is not "off".
 * - Neither, locally: the console transport, so a code is readable without a phone.
 * - Neither, anywhere else: misconfigured.
 */
export type TransportChoice =
	| { kind: "twilio"; accountSid: string; authToken: string }
	| { kind: "console" }
	| { kind: "misconfigured"; reason: string };

export function chooseTransport(input: {
	environment: string | null | undefined;
	accountSid: string | null | undefined;
	authToken: string | null | undefined;
}): TransportChoice {
	const accountSid = input.accountSid?.trim();
	const authToken = input.authToken?.trim();
	if (accountSid && authToken) return { kind: "twilio", accountSid, authToken };
	if (accountSid || authToken) {
		return { kind: "misconfigured", reason: "Set both TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN, or neither" };
	}
	if (isLocalEnvironment(input.environment)) return { kind: "console" };
	return {
		kind: "misconfigured",
		reason: `TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN are required when DEPLOYMENT_ENVIRONMENT is "${input.environment}"`,
	};
}

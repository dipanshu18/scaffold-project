import { isLocalEnvironment } from "./environment.pure";

/**
 * Which transport this process sends through. A discriminated union rather than a
 * boolean, because "misconfigured" is a real outcome the app must turn into a boot
 * failure — never a silent fallback to printing mail.
 *
 * - A Resend key always wins, locally too (to test real delivery from a laptop).
 * - No key, local: the console transport, so a sign-in code is readable without an inbox.
 * - No key, anywhere else: misconfigured. Falling back to the console there would put
 *   live sign-in codes into a deployed environment's logs.
 */
export type TransportChoice =
	| { kind: "resend"; apiKey: string }
	| { kind: "console" }
	| { kind: "misconfigured"; reason: string };

export function chooseTransport(input: {
	environment: string | null | undefined;
	resendApiKey: string | null | undefined;
}): TransportChoice {
	const apiKey = input.resendApiKey?.trim();
	if (apiKey) return { kind: "resend", apiKey };
	if (isLocalEnvironment(input.environment)) return { kind: "console" };
	return {
		kind: "misconfigured",
		reason: `RESEND_API_KEY is required when DEPLOYMENT_ENVIRONMENT is "${input.environment}"`,
	};
}

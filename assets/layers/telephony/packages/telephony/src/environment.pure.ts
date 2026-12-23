/**
 * What a text or a call may do depends on where it is sent from. Pure and env-free: the
 * app passes its `DEPLOYMENT_ENVIRONMENT` in.
 *
 * "Local" is exactly an unset/empty value or "development". Anything else, INCLUDING a
 * name nobody recognises (a preview environment, a typo), is treated as deployed: the
 * console transport refuses to exist there, and missing Twilio credentials are a boot
 * failure rather than texts printed into a deploy's logs.
 */
const LOCAL_ENVIRONMENTS: readonly string[] = ["", "development"];

function normalise(environment: string | null | undefined): string {
	return (environment ?? "").trim().toLowerCase();
}

export function isLocalEnvironment(environment: string | null | undefined): boolean {
	return LOCAL_ENVIRONMENTS.includes(normalise(environment));
}

/** Fails CLOSED: only an exact "production" may reach phones outside the test list. */
export function isProductionEnvironment(environment: string | null | undefined): boolean {
	return normalise(environment) === "production";
}

export const BODY_PREFIXES = {
	production: "",
	staging: "[STAGING] ",
	other: "[DEV] ",
} as const satisfies Record<"production" | "staging" | "other", string>;

/**
 * Marker prepended to every text body, applied at SEND time so a message that waited in
 * a queue across a deploy is labelled by whichever environment actually delivers it.
 */
export function bodyPrefix(environment: string | null | undefined): string {
	const name = normalise(environment);
	if (name === "production") return BODY_PREFIXES.production;
	if (name === "staging") return BODY_PREFIXES.staging;
	return BODY_PREFIXES.other;
}

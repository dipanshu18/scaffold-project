/**
 * What an email may do depends on where it is sent from. Pure and env-free: the app
 * passes its `DEPLOYMENT_ENVIRONMENT` in.
 *
 * "Local" is exactly an unset/empty value or "development" — the values a laptop's
 * `.env.local` has. Anything else, INCLUDING a name nobody recognises (a preview
 * environment, a typo), is treated as deployed: the console transport refuses to exist
 * there, and a missing Resend key is a boot failure rather than codes in a log.
 */
const LOCAL_ENVIRONMENTS: readonly string[] = ["", "development"];

export function isLocalEnvironment(environment: string | null | undefined): boolean {
	return LOCAL_ENVIRONMENTS.includes((environment ?? "").trim().toLowerCase());
}

export const SUBJECT_PREFIXES = {
	production: "",
	staging: "[STAGING] ",
	other: "[DEV] ",
} as const satisfies Record<"production" | "staging" | "other", string>;

/**
 * Marker prepended to every subject. Only an exact "production" sends unmarked mail, so
 * a mislabelled deploy shows up in the inbox instead of impersonating production.
 * Applied at SEND time, so a message that waited in a queue across a deploy is labelled
 * by whichever environment actually delivers it.
 */
export function subjectPrefix(environment: string | null | undefined): string {
	const name = (environment ?? "").trim().toLowerCase();
	if (name === "production") return SUBJECT_PREFIXES.production;
	if (name === "staging") return SUBJECT_PREFIXES.staging;
	return SUBJECT_PREFIXES.other;
}

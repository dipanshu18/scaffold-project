/**
 * What an inbound text asks for. Carriers and the CTIA define the standard keywords; a
 * message that is exactly one of them (ignoring case, spaces and trailing punctuation)
 * changes the sender's consent.
 *
 * Keyword matching is the FLOOR, not the whole rule: US regulations require honouring an
 * opt-out made in other reasonable words ("please stop texting me"). A `message` intent
 * is therefore not proof of consent — route it to whoever reads replies.
 */
export const OPT_OUT_KEYWORDS = [
	"STOP",
	"STOPALL",
	"UNSUBSCRIBE",
	"CANCEL",
	"END",
	"QUIT",
	"REVOKE",
	"OPTOUT",
] as const;
export const OPT_IN_KEYWORDS = ["START", "YES", "UNSTOP"] as const;
export const HELP_KEYWORDS = ["HELP", "INFO"] as const;

export type InboundIntent = "opt-out" | "opt-in" | "help" | "message";

/** Twilio's Advanced Opt-Out sends the keyword class it matched; trust it when present. */
const PROVIDER_TYPES: Record<string, InboundIntent> = { STOP: "opt-out", START: "opt-in", HELP: "help" };

function matches(keywords: readonly string[], word: string): boolean {
	return keywords.includes(word);
}

export function classifyInbound(input: { body: string; optOutType?: string | undefined }): InboundIntent {
	const fromProvider = input.optOutType ? PROVIDER_TYPES[input.optOutType.trim().toUpperCase()] : undefined;
	if (fromProvider) return fromProvider;
	const word = input.body
		.trim()
		.replace(/[.!?]+$/, "")
		.trim()
		.toUpperCase();
	if (matches(OPT_OUT_KEYWORDS, word)) return "opt-out";
	if (matches(OPT_IN_KEYWORDS, word)) return "opt-in";
	if (matches(HELP_KEYWORDS, word)) return "help";
	return "message";
}

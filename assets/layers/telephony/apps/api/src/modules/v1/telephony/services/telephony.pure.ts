/** Where Twilio's webhooks live under `/api/v1`. The module and the status callback url share it. */
export const TWILIO_WEBHOOK_PREFIX = "/telephony/twilio";

const V1_PREFIX = "/api/v1";

function trimBase(baseUrl: string): string {
	return baseUrl.trim().replace(/\/+$/, "");
}

/**
 * The url Twilio signed: the configured public base plus the path and query this request
 * arrived on. Behind a proxy `request.url` is the internal address, which never matches.
 */
export function publicWebhookUrl(baseUrl: string, requestUrl: string): string {
	const { pathname, search } = new URL(requestUrl);
	return `${trimBase(baseUrl)}${pathname}${search}`;
}

/** The status callback every outbound text and call reports to. */
export function statusCallbackUrl(baseUrl: string): string {
	return `${trimBase(baseUrl)}${V1_PREFIX}${TWILIO_WEBHOOK_PREFIX}/status`;
}

/** A comma-separated env list (`TELEPHONY_TEST_NUMBERS`), blanks dropped. */
export function parseList(value: string | undefined): string[] {
	return (value ?? "")
		.split(",")
		.map((item) => item.trim())
		.filter(Boolean);
}

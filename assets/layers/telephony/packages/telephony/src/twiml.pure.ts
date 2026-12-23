/**
 * TwiML — the XML a webhook answers Twilio with. Built here and nowhere else, because
 * the text inside comes from people (a name, a reply) and unescaped XML is an injection:
 * `</Say><Dial>+1900…</Dial>` in a name would place a call.
 */
export const TWIML_CONTENT_TYPE = "text/xml; charset=utf-8";

const XML_ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };

export function escapeXml(text: string): string {
	return text.replace(/[&<>"']/g, (char) => XML_ENTITIES[char] ?? char);
}

function document(inner: string): string {
	return `<?xml version="1.0" encoding="UTF-8"?><Response>${inner}</Response>`;
}

/** Acknowledge a webhook and do nothing — no reply text, no call action. */
export function emptyResponse(): string {
	return document("");
}

/** Reply to an inbound text. */
export function messageResponse(text: string): string {
	return document(`<Message>${escapeXml(text)}</Message>`);
}

/** Speak to a caller, then hang up (or stop and let a later verb continue). */
export function sayResponse(text: string, options: { hangup?: boolean } = {}): string {
	return document(`<Say>${escapeXml(text)}</Say>${options.hangup === false ? "" : "<Hangup/>"}`);
}

/**
 * Twilio signs every webhook: `X-Twilio-Signature` is base64(HMAC-SHA1(authToken, url +
 * each form field as key+value, sorted by key)). An unsigned or mis-signed request is not
 * from Twilio — anyone can POST "STOP" for someone else's number, or fake a delivery.
 *
 * `url` must be the PUBLIC url Twilio requested, query string included. Behind a proxy
 * `request.url` is the internal one, so the app rebuilds it from its configured base.
 *
 * Web Crypto only (no `node:` import); `crypto.subtle.verify` compares in constant time.
 */
const encoder = new TextEncoder();

function compareEntries([keyA, valueA]: [string, string], [keyB, valueB]: [string, string]): number {
	if (keyA !== keyB) return keyA < keyB ? -1 : 1;
	if (valueA === valueB) return 0;
	return valueA < valueB ? -1 : 1;
}

/** The exact string Twilio signs. Exported for tests and for debugging a mismatch. */
export function signedPayload(url: string, params: URLSearchParams): string {
	const pairs = [...params.entries()].sort(compareEntries);
	return url + pairs.map(([key, value]) => `${key}${value}`).join("");
}

function hmacKey(authToken: string, usage: "sign" | "verify"): Promise<CryptoKey> {
	return crypto.subtle.importKey("raw", encoder.encode(authToken), { name: "HMAC", hash: "SHA-1" }, false, [usage]);
}

function decodeBase64(text: string): Uint8Array<ArrayBuffer> | null {
	try {
		return Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
	} catch {
		return null;
	}
}

export async function verifyTwilioSignature(input: {
	authToken: string;
	url: string;
	params: URLSearchParams;
	signature: string | null | undefined;
}): Promise<boolean> {
	const expected = input.signature ? decodeBase64(input.signature) : null;
	if (!expected) return false;
	const key = await hmacKey(input.authToken, "verify");
	return crypto.subtle.verify("HMAC", key, expected, encoder.encode(signedPayload(input.url, input.params)));
}

/** Signs a request the way Twilio does — for tests, and for replaying a webhook locally with curl. */
export async function signTwilioRequest(input: {
	authToken: string;
	url: string;
	params: URLSearchParams;
}): Promise<string> {
	const key = await hmacKey(input.authToken, "sign");
	const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(signedPayload(input.url, input.params)));
	return btoa(String.fromCharCode(...new Uint8Array(signature)));
}

/**
 * Phone numbers enter as free text — a form field, a CSV, a CRM payload, a voicemail
 * transcription — and leave as ONE canonical form: E.164 (`+14155552671`). A raw number
 * stored as typed is not comparable, not deduplicable and not dialable.
 *
 * `libphonenumber-js` carries the numbering plans; this module only decides the policy:
 *
 * - Parsing NEVER throws. Free text is hostile input, so an unparseable or invalid
 *   number is `null`, and each caller decides whether that is a validation error or a
 *   skipped row.
 * - A national number (`(415) 555-2671`) needs a region. Pass the dealership's or
 *   user's country; without one, only an international `+…` number can be understood.
 *   Guessing the server's region is how a US number gets read as an Italian one.
 * - Display formatting is separate and explicit. Store E.164; format at the edge.
 */
import { type CountryCode, parsePhoneNumberFromString } from "libphonenumber-js";

export type { CountryCode };

/** Options shared by the readers: the region national numbers are assumed to belong to. */
export type PhoneOptions = {
	/** ISO 3166-1 alpha-2 region (`"US"`, `"GB"`) used for numbers that omit a country code. */
	readonly defaultCountry?: CountryCode;
};

export type PhoneStyle = "national" | "international";

function parse(raw: string | null | undefined, options: PhoneOptions) {
	const text = raw?.trim();
	if (!text) return undefined;
	const parsed = parsePhoneNumberFromString(text, options.defaultCountry);
	return parsed?.isValid() ? parsed : undefined;
}

/** The E.164 form (`+14155552671`), or `null` when the number is absent or invalid. */
export function toE164(raw: string | null | undefined, options: PhoneOptions = {}): string | null {
	return parse(raw, options)?.number ?? null;
}

/** Whether `raw` names a valid number. A thin read over `toE164`, for a form's inline check. */
export function isValidPhone(raw: string | null | undefined, options: PhoneOptions = {}): boolean {
	return toE164(raw, options) !== null;
}

/**
 * The national significant number — digits without the country code (`4155552671`).
 * This is the form legacy CRMs compare and search by; it is NOT a storage key (two
 * countries can share one).
 */
export function nationalDigits(raw: string | null | undefined, options: PhoneOptions = {}): string | null {
	return parse(raw, options)?.nationalNumber ?? null;
}

/** A display label: "(415) 555-2671" or "+1 415 555 2671", or `null` when it cannot be read. */
export function formatPhone(
	raw: string | null | undefined,
	options: PhoneOptions & { readonly style?: PhoneStyle } = {}
): string | null {
	const parsed = parse(raw, options);
	if (!parsed) return null;
	return parsed.format(options.style === "international" ? "INTERNATIONAL" : "NATIONAL");
}

/** The region a number claims (`"US"`), or `undefined` for a non-geographic number. */
export function regionOf(raw: string | null | undefined, options: PhoneOptions = {}): CountryCode | undefined {
	return parse(raw, options)?.country ?? undefined;
}

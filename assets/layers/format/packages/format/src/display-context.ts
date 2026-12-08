/**
 * Everything a display label depends on besides the value itself: what time it is,
 * whose calendar "today" is read in, and which language the label is written in.
 *
 * All three are INJECTED, never read from the host. A label computed from the host's
 * clock and time zone differs between the server that renders a page and the browser
 * that hydrates it, between a CI box in UTC and a laptop in Vancouver, and between a
 * manager's phone and the store whose "today" they are looking at. Passing them in
 * makes each of those a decision the caller writes down, and makes every test
 * deterministic without touching `process.env.TZ`.
 *
 * Time zone and locale are BRANDED: the only way to get one is through the parsers
 * here, which reject what `Intl` would throw on. So the formatters downstream never
 * throw, and an unknown zone from a database row or a header is handled once, at the
 * boundary, as a `Result`.
 */
import type { Result } from "@__SCOPE__/types/result";

/** A canonical IANA zone name (`"America/New_York"`) this runtime's `Intl` accepts. Made only by {@link parseTimeZone}. */
export type TimeZone = string & { readonly __brand: "TimeZone" };

/** A canonical BCP 47 tag (`"en-US"`) this runtime's `Intl` accepts. Made only by {@link parseLocale}. */
export type Locale = string & { readonly __brand: "Locale" };

/** "Now" and the zone it is read in — enough for day boundaries, which have no wording. */
export type ZonedClock = {
	/** The current instant. Apps pass their clock (`new Date()` at the call site); tests pass a fixed one. */
	readonly now: Date;
	/** Whose calendar decides what "today" is: the viewer's, or the business's own. */
	readonly timeZone: TimeZone;
};

/** A {@link ZonedClock} plus the language labels are rendered in. */
export type DisplayContext = ZonedClock & { readonly locale: Locale };

export type DisplayContextError = "INVALID_TIME_ZONE" | "INVALID_LOCALE" | "INVALID_NOW";

/**
 * Validate and canonicalise an IANA zone name. Case is normalised the way `Intl`
 * resolves it (`"america/new_york"` → `"America/New_York"`), so two spellings of one
 * zone compare equal afterwards.
 */
export function parseTimeZone(raw: string): Result<TimeZone, "INVALID_TIME_ZONE"> {
	const trimmed = raw.trim();
	if (!trimmed) return { success: false, error: "INVALID_TIME_ZONE" };
	try {
		const resolved = new Intl.DateTimeFormat("en-US", { timeZone: trimmed }).resolvedOptions().timeZone;
		return { success: true, data: resolved as TimeZone };
	} catch {
		return { success: false, error: "INVALID_TIME_ZONE" };
	}
}

/** Validate and canonicalise a BCP 47 language tag (`"en-us"` → `"en-US"`). */
export function parseLocale(raw: string): Result<Locale, "INVALID_LOCALE"> {
	const trimmed = raw.trim();
	if (!trimmed) return { success: false, error: "INVALID_LOCALE" };
	try {
		const [canonical] = Intl.getCanonicalLocales(trimmed);
		if (!canonical) return { success: false, error: "INVALID_LOCALE" };
		return { success: true, data: canonical as Locale };
	} catch {
		return { success: false, error: "INVALID_LOCALE" };
	}
}

/**
 * The one boundary an app builds its context through, from whatever it has: the
 * device's resolved zone and language, a user preference, or a business's stored zone.
 */
export function createDisplayContext(input: {
	now: Date;
	timeZone: string;
	locale: string;
}): Result<DisplayContext, DisplayContextError> {
	if (Number.isNaN(input.now.getTime())) return { success: false, error: "INVALID_NOW" };
	const timeZone = parseTimeZone(input.timeZone);
	if (!timeZone.success) return timeZone;
	const locale = parseLocale(input.locale);
	if (!locale.success) return locale;
	return { success: true, data: { now: input.now, timeZone: timeZone.data, locale: locale.data } };
}

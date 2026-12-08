import { describe, expect, test } from "bun:test";
import { type DisplayContext, type Locale, parseLocale, parseTimeZone, type TimeZone } from "./display-context";
import { formatRelativeTime } from "./relative-time";

const NOW = new Date("2025-03-12T18:45:00Z");

function locale(raw: string): Locale {
	const parsed = parseLocale(raw);
	if (!parsed.success) throw new Error(parsed.error);
	return parsed.data;
}

function zone(raw: string): TimeZone {
	const parsed = parseTimeZone(raw);
	if (!parsed.success) throw new Error(parsed.error);
	return parsed.data;
}

const context: Pick<DisplayContext, "now" | "locale"> = { now: NOW, locale: locale("en-US") };
const at = (offsetMs: number): Date => new Date(NOW.getTime() + offsetMs);

describe("formatRelativeTime", () => {
	test("renders past and future distances in the locale's words", () => {
		expect(formatRelativeTime(at(-2 * 60_000), context)).toBe("2 minutes ago");
		expect(formatRelativeTime(at(3 * 3_600_000), context)).toBe("in 3 hours");
		expect(formatRelativeTime(at(-86_400_000), context)).toBe("yesterday");
	});

	test("under 45 seconds is 'now'", () => {
		expect(formatRelativeTime(at(-10_000), context)).toBe("now");
	});

	test("an absent or unparseable value renders as empty", () => {
		expect(formatRelativeTime(null, context)).toBe("");
		expect(formatRelativeTime("not a date", context)).toBe("");
	});

	test("short style is available for dense rows", () => {
		expect(formatRelativeTime(at(-2 * 60_000), context, { style: "short" })).toContain("2 min");
	});

	test("the zone does not affect a relative label", () => {
		const tokyo: DisplayContext = { ...context, timeZone: zone("Asia/Tokyo") };
		expect(formatRelativeTime(at(-2 * 60_000), tokyo)).toBe("2 minutes ago");
	});
});

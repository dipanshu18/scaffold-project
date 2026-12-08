import { describe, expect, test } from "bun:test";
import { formatClockTime, formatCompactClockTime } from "./clock";
import { type Locale, parseLocale, parseTimeZone, type TimeZone } from "./display-context";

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

const NEW_YORK = zone("America/New_York");
const instant = new Date("2025-03-12T18:45:00Z"); // 2:45 PM in New York

describe("formatClockTime", () => {
	test("follows the locale's 12/24-hour convention", () => {
		expect(formatClockTime(instant, { timeZone: NEW_YORK, locale: locale("en-US") })).toBe("2:45 PM");
		expect(formatClockTime(instant, { timeZone: NEW_YORK, locale: locale("en-GB") })).toBe("14:45");
	});
});

describe("formatCompactClockTime", () => {
	test("drops the space before the meridiem and the :00 minutes", () => {
		const context = { timeZone: NEW_YORK, locale: locale("en-US") };
		expect(formatCompactClockTime(new Date("2025-03-12T18:00:00Z"), context)).toBe("2pm");
		expect(formatCompactClockTime(new Date("2025-03-12T18:30:00Z"), context)).toBe("2:30pm");
	});

	test("a 24-hour locale keeps its minutes", () => {
		expect(formatCompactClockTime(new Date("2025-03-12T19:00:00Z"), { timeZone: NEW_YORK, locale: locale("en-GB") })).toBe("15:00");
	});
});

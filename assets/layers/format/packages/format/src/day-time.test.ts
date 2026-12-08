import { describe, expect, test } from "bun:test";
import { type DisplayContext, type Locale, parseLocale, parseTimeZone, type TimeZone } from "./display-context";
import { formatDayLabel, formatDayTime } from "./day-time";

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

/** Wednesday 12 March 2025, 08:00 in New York. */
const context: DisplayContext = {
	now: new Date("2025-03-12T12:00:00Z"),
	timeZone: zone("America/New_York"),
	locale: locale("en-US"),
};

const day = (iso: string): Date => new Date(iso);

describe("formatDayLabel", () => {
	test("names today, yesterday and tomorrow", () => {
		expect(formatDayLabel(day("2025-03-12T18:45:00Z"), context)).toBe("today");
		expect(formatDayLabel(day("2025-03-11T18:45:00Z"), context)).toBe("yesterday");
		expect(formatDayLabel(day("2025-03-13T18:45:00Z"), context)).toBe("tomorrow");
	});

	test("the rest of the week keeps the weekday, the year does not", () => {
		expect(formatDayLabel(day("2025-03-14T18:45:00Z"), context)).toContain("Mar 14");
	});

	test("a date further out in the same year omits it; another year keeps it", () => {
		expect(formatDayLabel(day("2025-03-20T18:45:00Z"), context)).toBe("Mar 20");
		expect(formatDayLabel(day("2024-03-12T18:45:00Z"), context)).toContain("2024");
	});
});

describe("formatDayTime", () => {
	test("joins the day label and the wall-clock time", () => {
		expect(formatDayTime(day("2025-03-12T18:45:00Z"), context)).toBe("today, 2:45 PM");
	});
});

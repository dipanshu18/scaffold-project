import { describe, expect, test } from "bun:test";
import { parseTimeZone, type TimeZone } from "./display-context";
import {
	addCalendarDays,
	calendarDateAt,
	dayOfWeek,
	isSameCalendarDate,
	startOfCalendarDate,
	utcOffsetMs,
	wallTimeAt,
	zonedInstant,
} from "./zoned-time";

function zone(raw: string): TimeZone {
	const parsed = parseTimeZone(raw);
	if (!parsed.success) throw new Error(parsed.error);
	return parsed.data;
}

const NEW_YORK = zone("America/New_York");
const SANTIAGO = zone("America/Santiago");
const DAY_MS = 86_400_000;

describe("wallTimeAt / calendarDateAt", () => {
	test("reads the wall clock in the named zone, not the host's", () => {
		const instant = new Date("2025-03-12T18:45:00Z");
		expect(wallTimeAt(instant, NEW_YORK)).toEqual({
			year: 2025,
			month: 3,
			day: 12,
			hour: 14,
			minute: 45,
			second: 0,
			millisecond: 0,
		});
		expect(calendarDateAt(instant, NEW_YORK)).toEqual({ year: 2025, month: 3, day: 12 });
	});
});

describe("zonedInstant", () => {
	test("a spring-forward gap resolves forward by the gap's length", () => {
		// 02:30 does not exist in New York on 2025-03-09; the compatible rule is 03:30 EDT.
		const resolved = zonedInstant({ year: 2025, month: 3, day: 9, hour: 2, minute: 30, second: 0, millisecond: 0 }, NEW_YORK);
		expect(resolved.toISOString()).toBe("2025-03-09T07:30:00.000Z");
	});

	test("a fall-back overlap resolves to the earlier instant", () => {
		// 01:30 happens twice in New York on 2025-11-02; the first is EDT.
		const resolved = zonedInstant({ year: 2025, month: 11, day: 2, hour: 1, minute: 30, second: 0, millisecond: 0 }, NEW_YORK);
		expect(resolved.toISOString()).toBe("2025-11-02T05:30:00.000Z");
	});

	test("a day whose midnight was skipped starts at the first real instant", () => {
		// Chile jumped 00:00 → 01:00 on 2022-09-11.
		const start = startOfCalendarDate({ year: 2022, month: 9, day: 11 }, SANTIAGO);
		expect(start.toISOString()).toBe("2022-09-11T04:00:00.000Z");
		expect(wallTimeAt(start, SANTIAGO).hour).toBe(1);
	});
});

describe("utcOffsetMs", () => {
	test("follows the zone's DST offset", () => {
		expect(utcOffsetMs(Date.parse("2025-01-15T12:00:00Z"), NEW_YORK)).toBe(-5 * 3_600_000);
		expect(utcOffsetMs(Date.parse("2025-07-15T12:00:00Z"), NEW_YORK)).toBe(-4 * 3_600_000);
	});
});

describe("calendar helpers", () => {
	test("addCalendarDays rolls over months and years", () => {
		expect(addCalendarDays({ year: 2025, month: 3, day: 31 }, 1)).toEqual({ year: 2025, month: 4, day: 1 });
		expect(addCalendarDays({ year: 2025, month: 12, day: 31 }, 1)).toEqual({ year: 2026, month: 1, day: 1 });
		expect(addCalendarDays({ year: 2025, month: 3, day: 1 }, -1)).toEqual({ year: 2025, month: 2, day: 28 });
	});

	test("a calendar day moves by a day even when the zone's day is 23 hours long", () => {
		// 2025-03-09 is the 23-hour day in New York (DST starts at 02:00).
		const before = { year: 2025, month: 3, day: 9 };
		const after = addCalendarDays(before, 1);
		expect(Date.parse(startOfCalendarDate(after, NEW_YORK).toISOString()) - Date.parse(startOfCalendarDate(before, NEW_YORK).toISOString())).toBe(
			23 * 3_600_000
		);
	});

	test("dayOfWeek is a property of the date", () => {
		expect(dayOfWeek({ year: 2025, month: 3, day: 12 })).toBe(3); // Wednesday
	});

	test("isSameCalendarDate compares the full date", () => {
		expect(isSameCalendarDate({ year: 2025, month: 3, day: 12 }, { year: 2025, month: 3, day: 12 })).toBe(true);
		expect(isSameCalendarDate({ year: 2024, month: 3, day: 12 }, { year: 2025, month: 3, day: 12 })).toBe(false);
	});

	test("a half-open day window is exactly one calendar day", () => {
		const start = startOfCalendarDate({ year: 2025, month: 3, day: 12 }, NEW_YORK);
		const next = startOfCalendarDate({ year: 2025, month: 3, day: 13 }, NEW_YORK);
		expect(next.getTime() - start.getTime()).toBe(DAY_MS);
	});
});

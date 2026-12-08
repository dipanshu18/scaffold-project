import { describe, expect, test } from "bun:test";
import { calendarDayOffset, isSameCalendarYear } from "./day-time.pure";

const day = (year: number, month: number, d: number) => ({ year, month, day: d });

describe("calendarDayOffset", () => {
	test("counts whole calendar days, including across a month boundary", () => {
		expect(calendarDayOffset(day(2025, 3, 12), day(2025, 3, 12))).toBe(0);
		expect(calendarDayOffset(day(2025, 3, 11), day(2025, 3, 12))).toBe(-1);
		expect(calendarDayOffset(day(2025, 3, 13), day(2025, 3, 12))).toBe(1);
		expect(calendarDayOffset(day(2025, 4, 1), day(2025, 3, 31))).toBe(1);
	});
});

describe("isSameCalendarYear", () => {
	test("compares the year only", () => {
		expect(isSameCalendarYear(day(2025, 1, 1), day(2025, 12, 31))).toBe(true);
		expect(isSameCalendarYear(day(2024, 12, 31), day(2025, 1, 1))).toBe(false);
	});
});

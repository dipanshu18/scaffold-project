import { describe, expect, test } from "bun:test";
import { parseTimeZone, type TimeZone, type ZonedClock } from "./display-context";
import { isSameLocalDay, localDayStart, localDayWindow, localWeekWindow } from "./local-day";

function zone(raw: string): TimeZone {
	const parsed = parseTimeZone(raw);
	if (!parsed.success) throw new Error(parsed.error);
	return parsed.data;
}

const NEW_YORK = zone("America/New_York");
/** Wednesday 12 March 2025, 08:00 in New York. */
const clock: ZonedClock = { now: new Date("2025-03-12T12:00:00Z"), timeZone: NEW_YORK };

describe("localDayStart", () => {
	test("is the first instant of the day in the clock's zone", () => {
		expect(localDayStart(clock).toISOString()).toBe("2025-03-12T04:00:00.000Z");
	});
});

describe("localDayWindow", () => {
	test("is a half-open [from, to) range for the calendar day", () => {
		expect(localDayWindow(clock)).toEqual({ from: "2025-03-12T04:00:00.000Z", to: "2025-03-13T04:00:00.000Z" });
	});

	test("yesterday's `to` is exactly today's `from`", () => {
		expect(localDayWindow(clock, -1).to).toBe(localDayWindow(clock).from);
	});
});

describe("localWeekWindow", () => {
	test("starts on Monday by default and spans seven calendar days", () => {
		expect(localWeekWindow(clock)).toEqual({ from: "2025-03-10T04:00:00.000Z", to: "2025-03-17T04:00:00.000Z" });
	});

	test("honours another week start", () => {
		expect(localWeekWindow(clock, "sunday").from).toBe("2025-03-09T05:00:00.000Z");
	});
});

describe("isSameLocalDay", () => {
	test("compares the calendar day in the zone, not the instant", () => {
		const early = new Date("2025-03-12T04:30:00Z"); // 00:30 in New York
		const late = new Date("2025-03-13T03:30:00Z"); // 23:30 in New York
		expect(isSameLocalDay(early, late, NEW_YORK)).toBe(true);
		expect(isSameLocalDay(early, new Date("2025-03-13T04:30:00Z"), NEW_YORK)).toBe(false);
	});
});

import { describe, expect, test } from "bun:test";
import { relativeTimeBucket } from "./relative-time.pure";

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;

describe("relativeTimeBucket", () => {
	test("under 45 seconds is 'now' in both directions", () => {
		expect(relativeTimeBucket(0)).toBe("now");
		expect(relativeTimeBucket(-44 * SECOND)).toBe("now");
		expect(relativeTimeBucket(44 * SECOND)).toBe("now");
	});

	test("minutes and hours floor, so 59.9 minutes never reads as 60", () => {
		expect(relativeTimeBucket(-90 * SECOND)).toEqual({ value: -1, unit: "minute" });
		expect(relativeTimeBucket(-(HOUR - SECOND))).toEqual({ value: -59, unit: "minute" });
		expect(relativeTimeBucket(-(DAY - SECOND))).toEqual({ value: -23, unit: "hour" });
	});

	test("days, weeks, months and years each take over at their boundary", () => {
		expect(relativeTimeBucket(-DAY)).toEqual({ value: -1, unit: "day" });
		expect(relativeTimeBucket(-(WEEK - SECOND))).toEqual({ value: -6, unit: "day" });
		expect(relativeTimeBucket(-WEEK)).toEqual({ value: -1, unit: "week" });
		expect(relativeTimeBucket(-30 * DAY)).toEqual({ value: -1, unit: "month" });
		expect(relativeTimeBucket(-365 * DAY)).toEqual({ value: -1, unit: "year" });
	});

	test("a future instant keeps the sign positive", () => {
		expect(relativeTimeBucket(3 * HOUR)).toEqual({ value: 3, unit: "hour" });
	});
});

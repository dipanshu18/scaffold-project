import { describe, expect, test } from "bun:test";
import { toInstant } from "./instant";

describe("toInstant", () => {
	test("absent values are absent, not the epoch", () => {
		expect(toInstant(null)).toBeNull();
		expect(toInstant(undefined)).toBeNull();
		expect(toInstant("")).toBeNull();
	});

	test("reads ISO strings, epoch milliseconds and Dates", () => {
		const iso = "2025-03-12T18:45:00.000Z";
		expect(toInstant(iso)?.toISOString()).toBe(iso);
		expect(toInstant(Date.parse(iso))?.toISOString()).toBe(iso);
		expect(toInstant(new Date(iso))?.toISOString()).toBe(iso);
	});

	test("copies a Date instead of returning the caller's object", () => {
		const original = new Date("2025-03-12T18:45:00Z");
		const copy = toInstant(original);
		expect(copy).not.toBe(original);
		expect(copy?.getTime()).toBe(original.getTime());
	});

	test("an unparseable string is null, so callers render empty", () => {
		expect(toInstant("yesterday")).toBeNull();
		expect(toInstant(Number.NaN)).toBeNull();
	});
});

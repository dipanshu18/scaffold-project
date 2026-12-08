import { describe, expect, test } from "bun:test";
import { clampPageIndex, pageCount, pageRange, paginationSummary } from "./data-table.pure";

describe("pageCount", () => {
	test("counts whole and partial pages", () => {
		expect(pageCount(0, 10)).toBe(0);
		expect(pageCount(1, 10)).toBe(1);
		expect(pageCount(10, 10)).toBe(1);
		expect(pageCount(11, 10)).toBe(2);
		expect(pageCount(42, 10)).toBe(5);
	});

	test("returns 0 for a missing or invalid page size", () => {
		expect(pageCount(42, 0)).toBe(0);
		expect(pageCount(42, Number.NaN)).toBe(0);
	});
});

describe("clampPageIndex", () => {
	test("keeps an in-range page", () => {
		expect(clampPageIndex(2, 42, 10)).toBe(2);
	});

	test("clamps below zero and past the last page", () => {
		expect(clampPageIndex(-3, 42, 10)).toBe(0);
		expect(clampPageIndex(99, 42, 10)).toBe(4);
	});

	test("an empty table still has page 0", () => {
		expect(clampPageIndex(3, 0, 10)).toBe(0);
	});
});

describe("pageRange", () => {
	test("reports one-based, inclusive row numbers", () => {
		expect(pageRange(0, 10, 42)).toEqual({ start: 1, end: 10 });
		expect(pageRange(1, 10, 42)).toEqual({ start: 11, end: 20 });
		expect(pageRange(4, 10, 42)).toEqual({ start: 41, end: 42 });
	});

	test("a page past the end reports no rows rather than an invented range", () => {
		expect(pageRange(9, 10, 42)).toEqual({ start: 0, end: 0 });
	});

	test("an empty table has no range", () => {
		expect(pageRange(0, 10, 0)).toEqual({ start: 0, end: 0 });
	});
});

describe("paginationSummary", () => {
	test("describes the visible slice and the total", () => {
		expect(paginationSummary(0, 10, 42)).toBe("Showing 1–10 of 42");
		expect(paginationSummary(4, 10, 42)).toBe("Showing 41–42 of 42");
	});

	test("says no rows for an empty table", () => {
		expect(paginationSummary(0, 10, 0)).toBe("No rows");
	});
});

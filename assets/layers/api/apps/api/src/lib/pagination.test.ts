import { describe, expect, test } from "bun:test";
import { buildPage, clampPage, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from "./pagination";

describe("clampPage", () => {
	test("defaults to the first page", () => {
		expect(clampPage()).toEqual({ page: 1, pageSize: DEFAULT_PAGE_SIZE, offset: 0 });
	});

	test("clamps out-of-range input instead of rejecting it", () => {
		expect(clampPage(0, 0)).toEqual({ page: 1, pageSize: 1, offset: 0 });
		expect(clampPage(3, 10_000)).toEqual({ page: 3, pageSize: MAX_PAGE_SIZE, offset: 2 * MAX_PAGE_SIZE });
	});
});

describe("buildPage", () => {
	test("hasMore is true until the last row has been seen", () => {
		expect(buildPage([1, 2], { page: 1, pageSize: 2, total: 5 }).hasMore).toBe(true);
		expect(buildPage([5], { page: 3, pageSize: 2, total: 5 }).hasMore).toBe(false);
		expect(buildPage([], { page: 1, pageSize: 2, total: 0 }).hasMore).toBe(false);
	});
});

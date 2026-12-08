import { describe, expect, test } from "bun:test";
import { cacheKey, INVALID_CACHE_KEY } from "./keys.pure";

describe("cacheKey", () => {
	test("joins the namespace and segments with colons", () => {
		expect(cacheKey("org", "acme", "invoices", "page-2")).toEqual({ success: true, data: "org:acme:invoices:page-2" });
	});

	test("a namespace alone is a valid key", () => {
		expect(cacheKey("health")).toEqual({ success: true, data: "health" });
	});

	test("refuses empty, traversing and colon-bearing segments", () => {
		for (const segments of [[""], ["a", ""], [".."], ["a/b"], ["a:b"], ["a b"]]) {
			expect(cacheKey("ns", ...segments)).toEqual({ success: false, error: INVALID_CACHE_KEY });
		}
	});
});

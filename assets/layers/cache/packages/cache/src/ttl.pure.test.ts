import { describe, expect, test } from "bun:test";
import { DEFAULT_TTL_SECONDS, MAX_TTL_SECONDS, resolveTtl } from "./ttl.pure";

describe("resolveTtl", () => {
	test("a missing or non-positive request gets the default", () => {
		expect(resolveTtl()).toBe(DEFAULT_TTL_SECONDS);
		expect(resolveTtl(0)).toBe(DEFAULT_TTL_SECONDS);
		expect(resolveTtl(-5)).toBe(DEFAULT_TTL_SECONDS);
		expect(resolveTtl(Number.NaN)).toBe(DEFAULT_TTL_SECONDS);
	});

	test("a real request is floored and capped at a day", () => {
		expect(resolveTtl(90.9)).toBe(90);
		expect(resolveTtl(MAX_TTL_SECONDS + 1)).toBe(MAX_TTL_SECONDS);
	});
});

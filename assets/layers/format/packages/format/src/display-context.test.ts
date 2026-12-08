import { describe, expect, test } from "bun:test";
import { createDisplayContext, parseLocale, parseTimeZone } from "./display-context";

describe("parseTimeZone", () => {
	test("canonicalises the spelling Intl resolves", () => {
		const parsed = parseTimeZone("america/new_york");
		if (!parsed.success) throw new Error(parsed.error);
		expect(String(parsed.data)).toBe("America/New_York");
	});

	test("an unknown or empty zone is a Result error, not a throw", () => {
		expect(parseTimeZone("Mars/Olympus_Mons")).toEqual({ success: false, error: "INVALID_TIME_ZONE" });
		expect(parseTimeZone("   ")).toEqual({ success: false, error: "INVALID_TIME_ZONE" });
	});
});

describe("parseLocale", () => {
	test("canonicalises case", () => {
		const parsed = parseLocale("en-us");
		if (!parsed.success) throw new Error(parsed.error);
		expect(String(parsed.data)).toBe("en-US");
	});

	test("a malformed tag is a Result error", () => {
		expect(parseLocale("not a locale")).toEqual({ success: false, error: "INVALID_LOCALE" });
	});
});

describe("createDisplayContext", () => {
	test("builds a context from raw boundary values", () => {
		const now = new Date("2025-03-12T12:00:00Z");
		const built = createDisplayContext({ now, timeZone: "America/New_York", locale: "en-us" });
		if (!built.success) throw new Error(built.error);
		expect(built.data.now).toBe(now);
		expect(String(built.data.timeZone)).toBe("America/New_York");
		expect(String(built.data.locale)).toBe("en-US");
	});

	test("refuses an invalid instant and passes the zone/locale errors through", () => {
		expect(createDisplayContext({ now: new Date("nope"), timeZone: "UTC", locale: "en-US" })).toEqual({
			success: false,
			error: "INVALID_NOW",
		});
		expect(createDisplayContext({ now: new Date(), timeZone: "Nowhere", locale: "en-US" })).toEqual({
			success: false,
			error: "INVALID_TIME_ZONE",
		});
		expect(createDisplayContext({ now: new Date(), timeZone: "UTC", locale: "!!" })).toEqual({
			success: false,
			error: "INVALID_LOCALE",
		});
	});
});

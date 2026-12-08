import { describe, expect, test } from "bun:test";
import { formatPhone, isValidPhone, nationalDigits, regionOf, toE164 } from "./phone.pure";

describe("toE164", () => {
	test("reads an international number", () => {
		expect(toE164("+1 415 555 2671")).toBe("+14155552671");
	});

	test("reads a national number against the given region", () => {
		expect(toE164("(415) 555-2671", { defaultCountry: "US" })).toBe("+14155552671");
		expect(toE164("020 7946 0958", { defaultCountry: "GB" })).toBe("+442079460958");
	});

	test("a national number with no region is not guessed", () => {
		expect(toE164("(415) 555-2671")).toBeNull();
	});

	test("absent, empty and invalid input is null, never a throw", () => {
		expect(toE164(null)).toBeNull();
		expect(toE164(undefined)).toBeNull();
		expect(toE164("   ")).toBeNull();
		expect(toE164("call me maybe")).toBeNull();
		expect(toE164("123")).toBeNull();
	});

	test("an extension does not change the number", () => {
		expect(toE164("+1 415 555 2671 ext 4")).toBe("+14155552671");
	});
});

describe("isValidPhone", () => {
	test("answers without exposing the parsed number", () => {
		expect(isValidPhone("4155552671", { defaultCountry: "US" })).toBe(true);
		expect(isValidPhone("415555267", { defaultCountry: "US" })).toBe(false);
	});
});

describe("formatPhone", () => {
	test("formats for display without changing what is stored", () => {
		expect(formatPhone("+14155552671")).toBe("(415) 555-2671");
		expect(formatPhone("+14155552671", { style: "international" })).toBe("+1 415 555 2671");
		expect(formatPhone("+442079460958")).toContain("20 7946 0958");
	});

	test("an unreadable number has no label", () => {
		expect(formatPhone("nope")).toBeNull();
	});
});

describe("nationalDigits and regionOf", () => {
	test("the national digits are the CRM comparison form", () => {
		expect(nationalDigits("+14155552671")).toBe("4155552671");
	});

	test("the region comes from the number itself", () => {
		expect(regionOf("+14155552671")).toBe("US");
		expect(regionOf("+442079460958")).toBe("GB");
	});
});

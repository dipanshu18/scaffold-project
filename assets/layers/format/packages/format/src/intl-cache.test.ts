import { describe, expect, test } from "bun:test";
import { dateTimeFormat } from "./intl-cache";

describe("dateTimeFormat", () => {
	test("reuses one formatter per locale, zone and options triple", () => {
		const options = { hour: "numeric", minute: "2-digit" } as const;
		const first = dateTimeFormat("en-US", "UTC", options);
		expect(dateTimeFormat("en-US", "UTC", options)).toBe(first);
		expect(dateTimeFormat("en-GB", "UTC", options)).not.toBe(first);
		expect(dateTimeFormat("en-US", "America/New_York", options)).not.toBe(first);
	});
});

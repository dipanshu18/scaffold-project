import { describe, expect, test } from "bun:test";
import { err, errWithDetail, ok, type Result } from "./result";

describe("Result", () => {
	test("ok wraps data", () => {
		expect(ok(1)).toEqual({ success: true, data: 1 });
	});

	test("err keeps an Error's message and stringifies anything else", () => {
		expect(err(new Error("boom"))).toEqual({ success: false, error: "boom" });
		expect(err(404)).toEqual({ success: false, error: "404" });
	});

	test("narrowing on `success` is the only way to reach `data`", () => {
		const result: Result<number> = ok(2);
		expect(result.success ? result.data : null).toBe(2);
	});

	test("detail is readable but never serializes into a response", () => {
		const result = errWithDetail("Something went wrong. Please try again.", "duplicate key value (users_email_uidx)");
		expect(result.detail).toBe("duplicate key value (users_email_uidx)");
		expect(JSON.stringify(result)).toBe('{"success":false,"error":"Something went wrong. Please try again."}');
		expect(result).toEqual({ success: false, error: "Something went wrong. Please try again." });
	});

	test("detail is omitted when it adds nothing", () => {
		expect(errWithDetail("same", "same").detail).toBeUndefined();
	});
});

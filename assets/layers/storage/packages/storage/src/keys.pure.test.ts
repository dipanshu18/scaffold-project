import { describe, expect, test } from "bun:test";
import {
	DEFAULT_PRESIGN_SECONDS,
	extensionFor,
	INVALID_KEY_SEGMENT,
	isKeyUnder,
	MAX_PRESIGN_SECONDS,
	objectKey,
	presignSeconds,
} from "./keys.pure";

describe("objectKey", () => {
	test("joins id segments widest scope first", () => {
		expect(objectKey("attachments", "ws_1", "file_2.png")).toEqual({ success: true, data: "attachments/ws_1/file_2.png" });
	});

	test.each([
		["an empty segment", ["attachments", ""]],
		["a slash inside a segment", ["attachments", "ws/1"]],
		["a parent reference", ["attachments", ".."]],
		["a dotted traversal", ["attachments", "a..b"]],
		["a leading dot", [".hidden"]],
		["a space", ["my file.png"]],
		["no segments at all", []],
	])("refuses %s", (_label, segments) => {
		expect(objectKey(...segments)).toEqual({ success: false, error: INVALID_KEY_SEGMENT });
	});

	test("refuses an over-long segment", () => {
		expect(objectKey("a".repeat(129)).success).toBe(false);
	});
});

describe("isKeyUnder", () => {
	test("accepts a key strictly inside the prefix", () => {
		expect(isKeyUnder("attachments/ws_1/file.png", "attachments/ws_1/")).toBe(true);
		expect(isKeyUnder("attachments/ws_1/nested/file.png", "attachments/ws_1/")).toBe(true);
	});

	test("refuses a sibling tenant, the prefix itself, traversal and a prefix without a trailing slash", () => {
		expect(isKeyUnder("attachments/ws_10/file.png", "attachments/ws_1/")).toBe(false);
		expect(isKeyUnder("attachments/ws_1/", "attachments/ws_1/")).toBe(false);
		expect(isKeyUnder("attachments/ws_1/../ws_2/file.png", "attachments/ws_1/")).toBe(false);
		expect(isKeyUnder("attachments/ws_1/file.png", "attachments/ws_1")).toBe(false);
	});
});

describe("extensionFor", () => {
	test("normalises case and parameters", () => {
		expect(extensionFor("IMAGE/JPEG; charset=utf-8")).toBe("jpg");
	});

	test("an unknown type is .bin, never something the caller chose", () => {
		expect(extensionFor("application/x-sh")).toBe("bin");
		expect(extensionFor("")).toBe("bin");
	});
});

describe("presignSeconds", () => {
	test("defaults, floors and clamps", () => {
		expect(presignSeconds(undefined)).toBe(DEFAULT_PRESIGN_SECONDS);
		expect(presignSeconds(-5)).toBe(DEFAULT_PRESIGN_SECONDS);
		expect(presignSeconds(Number.NaN)).toBe(DEFAULT_PRESIGN_SECONDS);
		expect(presignSeconds(90.7)).toBe(90);
		expect(presignSeconds(10 * MAX_PRESIGN_SECONDS)).toBe(MAX_PRESIGN_SECONDS);
	});
});

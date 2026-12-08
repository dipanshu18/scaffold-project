import { describe, expect, test } from "bun:test";
import { INVALID_STORAGE_ENV, parseStorageEnv } from "./env";

const valid = {
	S3_ENDPOINT: "http://localhost:59100",
	S3_BUCKET: "files",
	S3_ACCESS_KEY_ID: "minioadmin",
	S3_SECRET_ACCESS_KEY: "minioadmin",
	S3_REGION: "us-east-1",
};

describe("parseStorageEnv", () => {
	test("accepts a complete configuration and defaults the region", () => {
		const parsed = parseStorageEnv({ ...valid, S3_REGION: undefined });
		if (!parsed.success) throw new Error(parsed.error);
		expect(parsed.data.S3_REGION).toBe("us-east-1");
	});

	test("a missing or malformed variable fails with the names, never the values", () => {
		const parsed = parseStorageEnv({ ...valid, S3_ENDPOINT: "not a url", S3_BUCKET: "" });
		expect(parsed.success).toBe(false);
		if (parsed.success) return;
		expect(parsed.error).toBe(INVALID_STORAGE_ENV);
		expect(parsed.detail).toContain("S3_ENDPOINT");
		expect(parsed.detail).toContain("S3_BUCKET");
		expect(parsed.detail).not.toContain("minioadmin");
	});
});

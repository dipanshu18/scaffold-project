import { describe, expect, test } from "bun:test";
import { JOB_ID_DELIMITER, jobId } from "./job-id.pure";

describe("jobId", () => {
	test("joins components with a hyphen", () => {
		expect(JOB_ID_DELIMITER).toBe("-");
		expect(jobId("report-sweep", "tenant-1")).toBe("report-sweep-tenant-1");
	});

	test("encodes a colon so it cannot split a BullMQ key", () => {
		expect(jobId("report-sweep", "tenant:1")).toBe("report-sweep-tenant%3A1");
	});

	test("encodes a space rather than producing an ambiguous id", () => {
		expect(jobId("a", "b c")).toBe("a-b%20c");
	});

	test("refuses an empty id or an empty component", () => {
		expect(() => jobId()).toThrow(/at least one/);
		expect(() => jobId("report-sweep", "")).toThrow(/non-empty/);
	});
});

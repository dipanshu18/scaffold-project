import { describe, expect, test } from "bun:test";
import { errWithDetail } from "@__SCOPE__/types/result";
import { resultError } from "./job-error";

describe("resultError", () => {
	test("names the step and the user-safe reason", () => {
		expect(resultError("load invoice", { success: false, error: "not found" }).message).toBe("load invoice: not found");
	});

	test("adds the hidden detail in brackets so the failed job explains itself", () => {
		const failure = errWithDetail("not found", "relation does not exist");
		expect(resultError("load invoice", failure).message).toBe("load invoice: not found [relation does not exist]");
	});
});

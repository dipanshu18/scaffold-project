import { describe, expect, test } from "bun:test";
import { decideDelivery } from "./delivery-gate.pure";

const TEST_PHONE = "+14155550100";
const CUSTOMER = "+14155552671";
const base = {
	environment: "production",
	channel: "sms" as const,
	recipient: CUSTOMER,
	optedOut: false,
	reachesPhones: true,
	testNumbers: new Set([TEST_PHONE]),
};

describe("decideDelivery", () => {
	test("production texts anyone who has not opted out", () => {
		expect(decideDelivery(base)).toEqual({ kind: "deliver" });
	});

	test("an opted-out number is never texted, in any environment", () => {
		for (const environment of ["production", "staging", undefined]) {
			expect(decideDelivery({ ...base, environment, optedOut: true, recipient: TEST_PHONE })).toEqual({
				kind: "skip",
				reason: "opted-out",
			});
		}
	});

	test("an SMS opt-out does not decide voice", () => {
		expect(decideDelivery({ ...base, channel: "voice", optedOut: true })).toEqual({ kind: "deliver" });
	});

	test("outside production a real transport reaches only the test numbers", () => {
		for (const environment of ["staging", "preview-pr-3", "development", undefined]) {
			expect(decideDelivery({ ...base, environment })).toEqual({ kind: "skip", reason: "not-a-test-number" });
			expect(decideDelivery({ ...base, environment, recipient: TEST_PHONE })).toEqual({ kind: "deliver" });
		}
	});

	test("an inert transport is not gated, so local logs show every message", () => {
		expect(decideDelivery({ ...base, environment: undefined, reachesPhones: false })).toEqual({ kind: "deliver" });
	});
});

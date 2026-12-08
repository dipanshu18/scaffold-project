import { describe, expect, test } from "bun:test";
import { isLocalEnvironment, subjectPrefix } from "./environment.pure";

describe("isLocalEnvironment", () => {
	test("unset, empty and development are local", () => {
		for (const name of [undefined, null, "", "  ", "development", "Development"]) {
			expect(isLocalEnvironment(name)).toBe(true);
		}
	});

	test("every other name is deployed — including ones nobody recognises", () => {
		for (const name of ["production", "staging", "preview-pr-12", "prod", "dev"]) {
			expect(isLocalEnvironment(name)).toBe(false);
		}
	});
});

describe("subjectPrefix", () => {
	test("only an exact production sends unmarked mail", () => {
		expect(subjectPrefix("production")).toBe("");
		expect(subjectPrefix("staging")).toBe("[STAGING] ");
		for (const name of [undefined, "", "development", "preview", "Prod"]) expect(subjectPrefix(name)).toBe("[DEV] ");
	});
});

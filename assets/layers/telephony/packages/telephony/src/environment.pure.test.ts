import { describe, expect, test } from "bun:test";
import { bodyPrefix, isLocalEnvironment, isProductionEnvironment } from "./environment.pure";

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

describe("isProductionEnvironment", () => {
	test("only an exact production counts", () => {
		expect(isProductionEnvironment("production")).toBe(true);
		expect(isProductionEnvironment(" Production ")).toBe(true);
		for (const name of [undefined, "", "prod", "staging", "production-eu"]) {
			expect(isProductionEnvironment(name)).toBe(false);
		}
	});
});

describe("bodyPrefix", () => {
	test("only production sends unmarked texts", () => {
		expect(bodyPrefix("production")).toBe("");
		expect(bodyPrefix("staging")).toBe("[STAGING] ");
		for (const name of [undefined, "", "development", "preview"]) expect(bodyPrefix(name)).toBe("[DEV] ");
	});
});

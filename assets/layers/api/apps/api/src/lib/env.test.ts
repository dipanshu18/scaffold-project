import { describe, expect, test } from "bun:test";
import { isDeployedEnvironment, isProduction, parseEnv } from "./env";

describe("parseEnv", () => {
	test("an empty environment boots with defaults", () => {
		const env = parseEnv({});
		expect(env.NODE_ENV).toBe("development");
		expect(env.PORT).toBe(__API_PORT__);
		expect(env.LOG_LEVEL).toBe("info");
	});

	test("coerces PORT and rejects a non-number", () => {
		expect(parseEnv({ PORT: "8080" }).PORT).toBe(8080);
		expect(() => parseEnv({ PORT: "abc" })).toThrow(/PORT/);
	});

	test("an empty string is unset", () => {
		expect(parseEnv({ CORS_ORIGINS: "" }).CORS_ORIGINS).toBeUndefined();
	});

	test("a deploy refuses to boot without its required variables, and names them", () => {
		expect(() => parseEnv({ DEPLOYMENT_ENVIRONMENT: "production" })).toThrow(/CORS_ORIGINS is required/);
		expect(() => parseEnv({ DEPLOYMENT_ENVIRONMENT: "staging" })).toThrow(/CORS_ORIGINS is required/);
	});

	test("the deploy gate is off locally and under test", () => {
		expect(() => parseEnv({})).not.toThrow();
		expect(() => parseEnv({ DEPLOYMENT_ENVIRONMENT: "production", NODE_ENV: "test" })).not.toThrow();
	});
});

describe("environment gates", () => {
	test("only the known names are deployed environments", () => {
		expect(isDeployedEnvironment("production")).toBe(true);
		expect(isDeployedEnvironment("staging")).toBe(true);
		expect(isDeployedEnvironment("development")).toBe(false);
		expect(isDeployedEnvironment(undefined)).toBe(false);
	});

	test("production fails closed on anything unrecognised", () => {
		expect(isProduction("production")).toBe(true);
		for (const name of ["Production", "prod", "staging", "", undefined]) expect(isProduction(name)).toBe(false);
	});
});

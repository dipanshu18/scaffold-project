import { describe, expect, test } from "bun:test";
import { isDeployedEnvironment, parseEnv } from "./env";

describe("parseEnv", () => {
	test("an empty environment boots with defaults", () => {
		const env = parseEnv({});
		expect(env.NODE_ENV).toBe("development");
		expect(env.PORT).toBe(__WORKER_PORT__);
		expect(env.LOG_LEVEL).toBe("info");
		expect(env.REDIS_URL).toBeUndefined();
	});

	test("coerces PORT and rejects a non-number", () => {
		expect(parseEnv({ PORT: "8080" }).PORT).toBe(8080);
		expect(() => parseEnv({ PORT: "abc" })).toThrow(/PORT/);
	});

	test("an empty string is unset", () => {
		expect(parseEnv({ REDIS_URL: "" }).REDIS_URL).toBeUndefined();
	});

	test("a deploy refuses to boot without Redis, and names the variable", () => {
		expect(() => parseEnv({ DEPLOYMENT_ENVIRONMENT: "production" })).toThrow(/REDIS_URL is required/);
		expect(() => parseEnv({ DEPLOYMENT_ENVIRONMENT: "staging" })).toThrow(/REDIS_URL is required/);
		expect(() => parseEnv({ DEPLOYMENT_ENVIRONMENT: "production", REDIS_URL: "redis://redis:6379" })).not.toThrow();
	});

	test("the deploy gate is off locally and under test", () => {
		expect(() => parseEnv({})).not.toThrow();
		expect(() => parseEnv({ DEPLOYMENT_ENVIRONMENT: "production", NODE_ENV: "test" })).not.toThrow();
	});
});

describe("isDeployedEnvironment", () => {
	test("only the known names count, and unknown fails closed", () => {
		expect(isDeployedEnvironment("production")).toBe(true);
		expect(isDeployedEnvironment("staging")).toBe(true);
		for (const name of ["Production", "prod", "development", "", undefined]) {
			expect(isDeployedEnvironment(name)).toBe(false);
		}
	});
});

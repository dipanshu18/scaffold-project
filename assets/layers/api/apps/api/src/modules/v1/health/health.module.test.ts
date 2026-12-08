import { describe, expect, test } from "bun:test";
import { createApp } from "@/app";

describe("GET /api/v1/health", () => {
	test("answers ok", async () => {
		const response = await createApp().handle(new Request("http://localhost/api/v1/health"));
		expect(response.status).toBe(200);
		expect(await response.json()).toMatchObject({ status: "ok" });
	});
});

describe("unknown routes", () => {
	test("render the unified error DTO", async () => {
		const response = await createApp().handle(new Request("http://localhost/api/v1/nope"));
		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({ error: "NOT_FOUND", message: "Not found" });
	});
});

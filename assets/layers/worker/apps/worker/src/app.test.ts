import { describe, expect, test } from "bun:test";
import { handleRequest } from "./app";

const status = { redis: true, workers: 1 };

describe("worker health app", () => {
	test("answers /health with what this process actually started", async () => {
		const response = handleRequest(new Request("http://worker/health"), status);
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ status: "ok", redis: true, workers: 1 });
	});

	test("reports a boot without Redis honestly instead of pretending to be healthy", async () => {
		const response = handleRequest(new Request("http://worker/health"), { redis: false, workers: 0 });
		expect(await response.json()).toEqual({ status: "ok", redis: false, workers: 0 });
	});

	test("every other path is a 404 — there is no public API here", async () => {
		const response = handleRequest(new Request("http://worker/api/v1/notes"), status);
		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({ error: "NOT_FOUND", message: "Not found" });
	});
});

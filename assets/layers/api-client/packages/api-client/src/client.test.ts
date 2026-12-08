import { describe, expect, test } from "bun:test";
import { createApiClient } from "./client";

function fakeFetch(body: unknown, status = 200) {
	const calls: Request[] = [];
	const fetch = async (input: Request): Promise<Response> => {
		calls.push(input);
		return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
	};
	return { fetch, calls };
}

describe("createApiClient", () => {
	test("calls the typed path against the injected base URL and fetch", async () => {
		const fake = fakeFetch({ status: "ok", timestamp: "2026-01-01T00:00:00.000Z" });
		const client = createApiClient({ baseUrl: "http://api.test/", fetch: fake.fetch });

		const { data, error } = await client.GET("/api/v1/health");

		expect(error).toBeUndefined();
		expect(data?.status).toBe("ok");
		expect(fake.calls[0]?.url).toBe("http://api.test/api/v1/health");
	});

	test("a non-2xx comes back as `error`, never as a thrown exception", async () => {
		const fake = fakeFetch({ error: "NOT_FOUND", message: "Note not found" }, 404);
		const client = createApiClient({ baseUrl: "http://api.test", fetch: fake.fetch });

		const { data, error } = await client.GET("/api/v1/notes/{id}", { params: { path: { id: "missing" } } });

		expect(data).toBeUndefined();
		expect(error).toMatchObject({ error: "NOT_FOUND" });
	});
});

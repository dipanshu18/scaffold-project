import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { type LogLine, setLogSink } from "@__SCOPE__/logger";
import { createApp } from "@/app";
import { notesService } from "@/modules/v1/notes/services/notes.service";
import { noteStore } from "@/modules/v1/notes/services/notes.store";

const BASE = "http://localhost/api/v1/notes";

function post(body: unknown): Request {
	return new Request(BASE, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(body),
	});
}

afterEach(() => {
	noteStore.clear();
});

describe("notes routes", () => {
	test("POST creates, GET lists", async () => {
		const app = createApp();
		const created = await app.handle(post({ title: "Launch plan", body: "Ship it" }));
		expect(created.status).toBe(201);

		const listed = await app.handle(new Request(`${BASE}?pageSize=10`));
		expect(listed.status).toBe(200);
		expect(await listed.json()).toMatchObject({ total: 1, hasMore: false, data: [{ title: "Launch plan" }] });
	});

	test("a bad body is a 400 naming each field", async () => {
		const response = await createApp().handle(post({ title: "" }));
		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ errors: [{ path: "title", message: "Enter a title" }] });
	});

	test("an unknown key is refused, not silently dropped", async () => {
		const response = await createApp().handle(post({ title: "ok", ownerId: "someone-else" }));
		expect(response.status).toBe(400);
	});

	test("a thrown ApiError renders as the unified error DTO", async () => {
		const response = await createApp().handle(new Request(`${BASE}/missing`));
		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({ error: "NOT_FOUND", message: "Note not found" });
	});

	test("a duplicate title is a 409", async () => {
		const app = createApp();
		await app.handle(post({ title: "Launch plan" }));
		const response = await app.handle(post({ title: "launch plan" }));
		expect(response.status).toBe(409);
		expect(await response.json()).toMatchObject({ error: "CONFLICT" });
	});

	test("an unexpected failure is an opaque 500, with the cause logged", async () => {
		const lines: LogLine[] = [];
		setLogSink((line) => lines.push(line));
		const list = spyOn(notesService, "list").mockRejectedValue(new Error("connection reset by peer"));
		try {
			const response = await createApp().handle(new Request(BASE));
			expect(response.status).toBe(500);
			expect(await response.json()).toEqual({ error: "INTERNAL", message: "Internal server error" });
			expect(lines).toHaveLength(1);
			expect(lines[0]).toMatchObject({ level: "error", path: "/api/v1/notes", cause: "connection reset by peer" });
		} finally {
			list.mockRestore();
			setLogSink(undefined);
		}
	});
});

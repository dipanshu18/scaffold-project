import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { ConflictError, InternalError, NotFoundError } from "@/errors";
import { notesService } from "./notes.service";
import { NOTE_TITLE_TAKEN, noteStore } from "./notes.store";

afterEach(() => {
	noteStore.clear();
});

describe("notesService", () => {
	test("creates and reads back a note", async () => {
		const created = await notesService.create({ title: "Launch plan", body: "Ship it" });
		expect(await notesService.get(created.id)).toEqual(created);
	});

	test("pages newest first and reports hasMore", async () => {
		for (const title of ["a", "b", "c"]) await notesService.create({ title, body: "" });
		const page = await notesService.list({ page: 1, pageSize: 2 });
		expect(page.data).toHaveLength(2);
		expect(page).toMatchObject({ page: 1, pageSize: 2, total: 3, hasMore: true });
	});

	test("a missing note is a 404", async () => {
		await expect(notesService.get("missing")).rejects.toBeInstanceOf(NotFoundError);
	});

	test("a known business-rule failure maps to its own status", async () => {
		await notesService.create({ title: "Launch plan", body: "" });
		await expect(notesService.create({ title: " launch PLAN ", body: "" })).rejects.toBeInstanceOf(ConflictError);
	});

	test("any other failure from below is a 500, never a leaked success", async () => {
		const list = spyOn(noteStore, "list").mockResolvedValue({ success: false, error: "connection reset" });
		try {
			await expect(notesService.list({})).rejects.toBeInstanceOf(InternalError);
		} finally {
			list.mockRestore();
		}
	});

	test("the conflict message is the stable one the store exports", async () => {
		await notesService.create({ title: "x", body: "" });
		await expect(notesService.create({ title: "x", body: "" })).rejects.toThrow(NOTE_TITLE_TAKEN);
	});
});

/**
 * INTEGRATION tests: real PostgreSQL, real constraints. Skipped unless
 * RUN_INTEGRATION=1 and DATABASE_URL are set, so `bun test` stays hermetic:
 *
 *   bun run dev:services && bun run db:migrate
 *   bun run test:integration
 *
 * Each suite owns a random scope id, creates what it needs and removes it after —
 * no shared fixtures, no dependence on seed data, safe to run beside other suites.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { getDb } from "../client";
import { note } from "../schema/note.schema";
import { NOTE_TITLE_TAKEN } from "./note.pure";
import { noteService } from "./note.service";

const enabled = Bun.env.RUN_INTEGRATION === "1" && Boolean(Bun.env.DATABASE_URL);
const workspaceId = crypto.randomUUID();
const otherWorkspaceId = crypto.randomUUID();

describe.skipIf(!enabled)("noteService against PostgreSQL", () => {
	afterAll(async () => {
		await getDb().delete(note).where(eq(note.workspaceId, workspaceId));
		await getDb().delete(note).where(eq(note.workspaceId, otherWorkspaceId));
	});

	test("creates, lists newest first, and reads back", async () => {
		const first = await noteService.create(workspaceId, { title: "First", body: "" });
		const second = await noteService.create(workspaceId, { title: "Second", body: "hello" });
		if (!first.success || !second.success) throw new Error("create failed");

		const listed = await noteService.list(workspaceId, { offset: 0, limit: 10 });
		expect(listed.success && listed.data.total).toBe(2);
		expect(await noteService.getById(workspaceId, second.data.id)).toEqual(second);
	});

	test("a title is unique per workspace ignoring case", async () => {
		expect(await noteService.create(workspaceId, { title: "first", body: "" })).toEqual({
			success: false,
			error: NOTE_TITLE_TAKEN,
		});
		const elsewhere = await noteService.create(otherWorkspaceId, { title: "First", body: "" });
		expect(elsewhere.success).toBe(true);
	});

	test("one workspace cannot read another's row by id", async () => {
		const mine = await noteService.create(workspaceId, { title: "Private", body: "" });
		if (!mine.success) throw new Error("create failed");
		expect(await noteService.getById(otherWorkspaceId, mine.data.id)).toEqual({ success: true, data: null });
	});

	test("a soft-deleted note disappears from reads and frees its title", async () => {
		const created = await noteService.create(workspaceId, { title: "Temporary", body: "" });
		if (!created.success) throw new Error("create failed");

		const deleted = await noteService.softDelete(workspaceId, created.data.id);
		expect(deleted.success && deleted.data?.status).toBe("DELETED");
		expect(await noteService.getById(workspaceId, created.data.id)).toEqual({ success: true, data: null });
		expect(await noteService.softDelete(workspaceId, created.data.id)).toEqual({ success: true, data: null });
		expect((await noteService.create(workspaceId, { title: "Temporary", body: "" })).success).toBe(true);
	});
});

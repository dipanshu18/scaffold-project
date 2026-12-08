/**
 * UNIT tests: no database. `getDb` is replaced with a fake that records the `where`
 * a query was built with, which is then compiled to SQL — so "is this read scoped
 * and does it hide deleted rows?" is asserted on the real predicate, not on a mock's
 * say-so. Behaviour that needs PostgreSQL itself (constraints, races) belongs in
 * `*.integration.test.ts`.
 */
import { afterEach, describe, expect, spyOn, test } from "bun:test";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import * as client from "../client";
import type { Note } from "../schema/note.schema";
import { noteService } from "./note.service";

const WORKSPACE_ID = "11111111-1111-4111-8111-111111111111";
const NOTE_ID = "22222222-2222-4222-8222-222222222222";

function row(overrides: Partial<Note> = {}): Note {
	return {
		id: NOTE_ID,
		workspaceId: WORKSPACE_ID,
		title: "Launch plan",
		body: "",
		status: "ACTIVE",
		createdAt: new Date("2026-01-01T00:00:00.000Z"),
		updatedAt: new Date("2026-01-01T00:00:00.000Z"),
		...overrides,
	};
}

function compile(where: unknown): { sql: string; params: unknown[] } {
	const query = new PgDialect().sqlToQuery(where as SQL);
	return { sql: query.sql, params: query.params };
}

/** A `select().from().where().limit()` chain that resolves to `rows` and captures the predicate. */
function fakeSelectDb(rows: unknown[]) {
	const captured: { where?: unknown } = {};
	const chain = {
		from: () => chain,
		where: (where: unknown) => {
			captured.where = where;
			return chain;
		},
		limit: () => Promise.resolve(rows),
	};
	return { db: { select: () => chain } as unknown as client.DrizzleDb, captured };
}

afterEach(() => {
	spyOn(client, "getDb").mockRestore();
});

describe("noteService.getById", () => {
	test("scopes to the workspace and hides soft-deleted rows", async () => {
		const { db, captured } = fakeSelectDb([row()]);
		spyOn(client, "getDb").mockReturnValue(db);

		const result = await noteService.getById(WORKSPACE_ID, NOTE_ID);

		expect(result).toEqual({ success: true, data: row() });
		const { sql, params } = compile(captured.where);
		expect(sql).toContain('"workspace_id"');
		expect(sql).toContain('"status" <>');
		expect(params).toEqual([WORKSPACE_ID, NOTE_ID, "DELETED"]);
	});

	test("a missing row is ok(null), not an error", async () => {
		spyOn(client, "getDb").mockReturnValue(fakeSelectDb([]).db);
		expect(await noteService.getById(WORKSPACE_ID, NOTE_ID)).toEqual({ success: true, data: null });
	});

	test("a driver failure is a user-safe error result — it never throws", async () => {
		spyOn(client, "getDb").mockImplementation(() => {
			throw new Error("connect ECONNREFUSED 127.0.0.1:5432");
		});
		const result = await noteService.getById(WORKSPACE_ID, NOTE_ID);
		expect(result).toEqual({ success: false, error: "Something went wrong. Please try again." });
		expect(result.success ? undefined : result.detail).toContain("ECONNREFUSED");
	});
});

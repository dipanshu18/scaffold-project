import { type AsyncResult, err, ok } from "@__SCOPE__/types/result";
import { and, count, desc, eq, ne, sql } from "drizzle-orm";
import { type DrizzleDb, getDb } from "../client";
import { dbErr, isPgUniqueViolation } from "../errors";
import { type Note, note } from "../schema/note.schema";
import { NOTE_TITLE_TAKEN } from "./note.pure";

/** Thrown INSIDE a transaction to roll it back and surface a business-rule message. */
class ServiceError extends Error {}

/** Hand-written and narrow: a service never accepts a whole `$inferInsert`. */
export type NoteCreate = { title: string; body: string };

/**
 * Pure database interaction. The rules every service follows:
 *
 * - **Never throws.** Every method returns `AsyncResult`; the catch returns `dbErr(e)`.
 * - **Tenant scope is the first parameter** and appears in every `where`. There is no
 *   unscoped read to forget to filter.
 * - **No input validation here.** The API boundary already validated with zod; this
 *   layer takes typed values.
 * - **Soft delete only.** Reads exclude `DELETED`; nothing issues a `DELETE`.
 * - **Mutations run in a transaction**, and a business rule that fails inside one
 *   throws `ServiceError` so the transaction rolls back.
 * - **A missing row is `ok(null)`**, not an error: "not found" is a normal answer.
 */
export class NoteService {
	private client(): DrizzleDb {
		return getDb();
	}

	async list(
		workspaceId: string,
		page: { offset: number; limit: number }
	): AsyncResult<{ rows: Note[]; total: number }> {
		try {
			const live = and(eq(note.workspaceId, workspaceId), ne(note.status, "DELETED"));
			const [rows, [totals]] = await Promise.all([
				this.client()
					.select()
					.from(note)
					.where(live)
					.orderBy(desc(note.createdAt))
					.limit(page.limit)
					.offset(page.offset),
				this.client().select({ total: count() }).from(note).where(live),
			]);
			return ok({ rows, total: totals?.total ?? 0 });
		} catch (e) {
			return dbErr(e);
		}
	}

	async getById(workspaceId: string, id: string): AsyncResult<Note | null> {
		try {
			const [row] = await this.client()
				.select()
				.from(note)
				.where(and(eq(note.workspaceId, workspaceId), eq(note.id, id), ne(note.status, "DELETED")))
				.limit(1);
			return ok(row ?? null);
		} catch (e) {
			return dbErr(e);
		}
	}

	async create(workspaceId: string, data: NoteCreate): AsyncResult<Note> {
		try {
			const created = await this.client().transaction(async (tx) => {
				const [existing] = await tx
					.select({ id: note.id })
					.from(note)
					.where(
						and(
							eq(note.workspaceId, workspaceId),
							ne(note.status, "DELETED"),
							sql`lower(${note.title}) = lower(${data.title})`
						)
					)
					.limit(1);
				if (existing) throw new ServiceError(NOTE_TITLE_TAKEN);

				const [row] = await tx.insert(note).values({ workspaceId, title: data.title, body: data.body }).returning();
				if (!row) throw new ServiceError("Failed to save the note");
				return row;
			});
			return ok(created);
		} catch (e) {
			if (e instanceof ServiceError) return err(e.message);
			// Two creates can both pass the check above; the unique index decides the race.
			if (isPgUniqueViolation(e, ["note_workspace_title_uidx"])) return err(NOTE_TITLE_TAKEN);
			return dbErr(e);
		}
	}

	/** Returns the deleted row, or `null` when it was already gone — which is not an error. */
	async softDelete(workspaceId: string, id: string): AsyncResult<Note | null> {
		try {
			const [row] = await this.client()
				.update(note)
				.set({ status: "DELETED" })
				.where(and(eq(note.workspaceId, workspaceId), eq(note.id, id), ne(note.status, "DELETED")))
				.returning();
			return ok(row ?? null);
		} catch (e) {
			return dbErr(e);
		}
	}
}

export const noteService = new NoteService();

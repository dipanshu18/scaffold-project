import { type AsyncResult, err, ok } from "@__SCOPE__/types/result";
import { type NoteRow, noteTitleKey } from "@/modules/v1/notes/services/notes.pure";

/**
 * STAND-IN for a database service — replace it with one from the database package
 * (see the scaffold skill's references/database.md). It is in-memory so the example
 * module runs with no infrastructure, but it keeps the contract a real one has:
 *
 * - every method returns `AsyncResult` and never throws
 * - a business rule that fails is a stable, exported message the caller can match on
 */
export const NOTE_TITLE_TAKEN = "A note with this title already exists";

export class NoteStore {
	private readonly rows = new Map<string, NoteRow>();

	async list(input: { offset: number; limit: number }): AsyncResult<{ rows: NoteRow[]; total: number }> {
		const all = [...this.rows.values()].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
		return ok({ rows: all.slice(input.offset, input.offset + input.limit), total: all.length });
	}

	async getById(id: string): AsyncResult<NoteRow | null> {
		return ok(this.rows.get(id) ?? null);
	}

	async create(input: { title: string; body: string }): AsyncResult<NoteRow> {
		const key = noteTitleKey(input.title);
		for (const row of this.rows.values()) {
			if (noteTitleKey(row.title) === key) return err(NOTE_TITLE_TAKEN);
		}
		const row: NoteRow = { id: crypto.randomUUID(), title: input.title, body: input.body, createdAt: new Date() };
		this.rows.set(row.id, row);
		return ok(row);
	}

	/** Tests only. */
	clear(): void {
		this.rows.clear();
	}
}

export const noteStore = new NoteStore();

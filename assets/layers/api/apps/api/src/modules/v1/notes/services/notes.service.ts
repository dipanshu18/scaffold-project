import { ConflictError, InternalError, NotFoundError } from "@/errors";
import { buildPage, clampPage, type Page } from "@/lib/pagination";
import type { CreateNoteBody } from "@/modules/v1/notes/notes.schema";
import { type NoteView, toNoteView } from "@/modules/v1/notes/services/notes.pure";
import { NOTE_TITLE_TAKEN, noteStore } from "@/modules/v1/notes/services/notes.store";

/**
 * The module's use cases. This layer is where a `Result` from below becomes an HTTP
 * outcome: it inspects `success`, and THROWS the ApiError that says what the client
 * should see. It never builds a response body and never returns a `Result` upward.
 *
 * Exported as one instance so a route test can `spyOn(notesService, "list")` and a
 * service test can `spyOn(noteStore, "list")` — no container, no mocking library.
 */
export class NotesService {
	async list(query: { page?: number; pageSize?: number }): Promise<Page<NoteView>> {
		const { page, pageSize, offset } = clampPage(query.page, query.pageSize);
		const result = await noteStore.list({ offset, limit: pageSize });
		if (!result.success) throw new InternalError(result.error);
		return buildPage(result.data.rows.map(toNoteView), { page, pageSize, total: result.data.total });
	}

	async get(id: string): Promise<NoteView> {
		const result = await noteStore.getById(id);
		if (!result.success) throw new InternalError(result.error);
		if (!result.data) throw new NotFoundError("Note not found");
		return toNoteView(result.data);
	}

	async create(input: CreateNoteBody): Promise<NoteView> {
		const result = await noteStore.create(input);
		if (!result.success) {
			if (result.error === NOTE_TITLE_TAKEN) throw new ConflictError(result.error);
			throw new InternalError(result.error);
		}
		return toNoteView(result.data);
	}
}

export const notesService = new NotesService();

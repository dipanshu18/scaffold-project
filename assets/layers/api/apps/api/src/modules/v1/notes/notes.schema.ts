import { t } from "elysia";
import { z } from "zod";
import { errorResponse, paginatedResponse, paginationQuery, validationErrorResponse } from "@/lib/response-schemas";
import { NOTE_TITLE_MAX } from "@/modules/v1/notes/services/notes.pure";

// ── Request bodies (zod — validated in the handler, mirrored to OpenAPI via jsonBody) ──

/** `strictObject`: an unknown key is a 400, never a 200 that silently drops the field. */
export const createNoteBodySchema = z.strictObject({
	title: z
		.string()
		.trim()
		.min(1, "Enter a title")
		.max(NOTE_TITLE_MAX, `Keep the title under ${NOTE_TITLE_MAX} characters`),
	body: z.string().max(10_000, "Keep the note under 10,000 characters").default(""),
});
export type CreateNoteBody = z.infer<typeof createNoteBodySchema>;

// ── Queries and responses (typebox — see lib/response-schemas.ts) ──────────────────

export const listNotesQuery = paginationQuery;

/** Every field a client reads must be listed: Elysia strips the rest. `createdAt` is ISO-8601. */
const noteView = t.Object({
	id: t.String(),
	title: t.String(),
	body: t.String(),
	createdAt: t.String({ format: "date-time" }),
});

export const listNotesResponse = { 200: paginatedResponse(noteView), 400: errorResponse, 500: errorResponse };
export const getNoteResponse = { 200: noteView, 404: errorResponse, 500: errorResponse };
export const createNoteResponse = {
	201: noteView,
	400: validationErrorResponse,
	409: errorResponse,
	500: errorResponse,
};

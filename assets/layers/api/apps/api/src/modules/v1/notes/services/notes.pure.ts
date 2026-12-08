/**
 * Pure decisions for notes: no I/O, no framework, no clock. Everything here is
 * testable with plain values, which is why it lives apart from the service.
 */

export const NOTE_TITLE_MAX = 120;

/** The stored row. In a real module this type comes from the database package. */
export type NoteRow = { id: string; title: string; body: string; createdAt: Date };

/** The wire shape. Dates leave the server as ISO-8601 strings. */
export type NoteView = { id: string; title: string; body: string; createdAt: string };

export function toNoteView(row: NoteRow): NoteView {
	return { id: row.id, title: row.title, body: row.body, createdAt: row.createdAt.toISOString() };
}

/** Titles are unique ignoring case and surrounding whitespace. */
export function noteTitleKey(title: string): string {
	return title.trim().toLowerCase();
}

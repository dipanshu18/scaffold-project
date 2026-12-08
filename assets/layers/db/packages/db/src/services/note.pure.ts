/**
 * Browser-safe facts about notes: no drizzle, no tables, no runtime import beyond
 * other `.pure.ts` files. The API, the web app and the mobile app all import these,
 * so the union a column stores and the options a select offers cannot disagree.
 */

/** An `as const` tuple is the single source: the type, a zod enum and a UI list all derive from it. */
export const NOTE_STATUSES = ["ACTIVE", "ARCHIVED", "DELETED"] as const;
export type NoteStatus = (typeof NOTE_STATUSES)[number];

export const NOTE_TITLE_MAX = 120;

/**
 * A business-rule failure is a STABLE exported message. Callers match on the
 * constant (to choose a 409 over a 500), and `errors.ts` maps the backing
 * constraint to the same text.
 */
export const NOTE_TITLE_TAKEN = "A note with this title already exists";

/** Labels are exhaustive by construction: a new status fails to typecheck until it has one. */
export const NOTE_STATUS_LABELS = {
	ACTIVE: "Active",
	ARCHIVED: "Archived",
	DELETED: "Deleted",
} as const satisfies Record<NoteStatus, string>;

export function isVisibleNoteStatus(status: NoteStatus): boolean {
	return status !== "DELETED";
}

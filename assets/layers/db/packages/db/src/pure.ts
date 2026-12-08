/**
 * The BROWSER-SAFE entry (`@__SCOPE__/db/pure`): only `services/*.pure.ts`, re-exported
 * by name. No tables, no drizzle, no Bun built-ins — a web or mobile bundle can
 * import it. `pgTable(...)` is a side-effecting call bundlers cannot shake out, so
 * importing the schema for one constant would drag every table into the client.
 *
 * `pure-entry.contract.test.ts` fails the build if a pure file grows a server import.
 */
export {
	isVisibleNoteStatus,
	NOTE_STATUS_LABELS,
	NOTE_STATUSES,
	NOTE_TITLE_MAX,
	NOTE_TITLE_TAKEN,
	type NoteStatus,
} from "./services/note.pure";

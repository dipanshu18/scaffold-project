/**
 * The SERVER entry (`@__SCOPE__/db/server`): the client and every service instance,
 * re-exported by name. Never import this from code that can reach a browser bundle —
 * it pulls in the Bun-only database driver.
 */
export { type DrizzleDb, type DrizzleExecutor, type DrizzleTx, getDb } from "./client";
export { dbErr, dbErrorDetail, friendlyDbError, isPgUniqueViolation } from "./errors";
export type { NewNote, Note } from "./schema/note.schema";
export { type NoteCreate, NoteService, noteService } from "./services/note.service";

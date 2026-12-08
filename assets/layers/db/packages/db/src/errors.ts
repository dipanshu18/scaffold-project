import { type ErrorResult, errWithDetail } from "@__SCOPE__/types/result";
import { NOTE_TITLE_TAKEN } from "./services/note.pure";

/**
 * Turns a database error into something safe to show a person, while keeping the
 * real cause for logs.
 *
 * A constraint is the last line of defence for a business rule, so each one that a
 * user can trip maps to the SAME exported message its service returns — a race that
 * slips past the service's own check still produces the right answer.
 */
const CONSTRAINT_MESSAGES: Record<string, string> = {
	note_workspace_title_uidx: NOTE_TITLE_TAKEN,
};

/** Generic messages by PostgreSQL error code, for constraints with no specific entry. */
const PG_CODE_MESSAGES: Record<string, string> = {
	"23505": "This record already exists",
	"23503": "This operation references a record that doesn't exist",
	"23502": "A required field is missing",
	"23514": "A value doesn't meet the required conditions",
};

const FALLBACK_MESSAGE = "Something went wrong. Please try again.";

/** The driver error Drizzle wraps as `error.cause`. `errno` holds the 5-character PG code. */
interface PgCause {
	errno?: string;
	code?: string;
	message?: string;
	constraint?: string;
	constraint_name?: string;
	table?: string;
}

function pgCause(error: Error): PgCause | undefined {
	const cause = (error as Error & { cause?: unknown }).cause;
	return cause && typeof cause === "object" ? (cause as PgCause) : undefined;
}

function pgCode(error: Error): string | undefined {
	const cause = pgCause(error);
	return cause?.errno ?? cause?.code;
}

export function pgConstraintName(error: unknown): string | undefined {
	if (!(error instanceof Error)) return undefined;
	const cause = pgCause(error);
	return cause?.constraint ?? cause?.constraint_name ?? error.message.match(/constraint "([^"]+)"/)?.[1];
}

/**
 * True for a unique violation. With `constraints`, the violation must NAME one of
 * them: an unnamed or unrelated 23505 is never guessed into a domain-specific error.
 */
export function isPgUniqueViolation(error: unknown, constraints?: readonly string[]): boolean {
	if (!(error instanceof Error) || pgCode(error) !== "23505") return false;
	if (!constraints) return true;
	const constraint = pgConstraintName(error);
	return constraint !== undefined && constraints.includes(constraint);
}

/** User-safe: a constraint-specific message, else a generic one by PG code, else the fallback. */
export function friendlyDbError(error: unknown): string {
	if (!(error instanceof Error)) return FALLBACK_MESSAGE;
	const constraint = pgConstraintName(error);
	const code = pgCode(error);
	return (
		(constraint ? CONSTRAINT_MESSAGES[constraint] : undefined) ??
		(code ? PG_CODE_MESSAGES[code] : undefined) ??
		FALLBACK_MESSAGE
	);
}

/**
 * The diagnostic half: what actually failed, safe to persist. Never includes query
 * parameters or PostgreSQL's row `detail` ("Key (email)=(…)"), which carry user data.
 */
export function dbErrorDetail(error: unknown): string {
	if (!(error instanceof Error)) return String(error);
	const cause = pgCause(error);
	const code = pgCode(error);
	if (!cause || !code)
		return error.message.startsWith("Failed query:") ? "query failed with no driver cause" : error.message;
	const constraint = cause.constraint ?? cause.constraint_name;
	const context = [cause.table ? `table=${cause.table}` : null, constraint ? `constraint=${constraint}` : null].filter(
		(part): part is string => part !== null
	);
	const head = cause.message ? `pg ${code}: ${cause.message}` : `pg ${code}`;
	return context.length > 0 ? `${head} (${context.join(" ")})` : head;
}

/**
 * The service-layer catch result: a user-safe `error`, plus the real cause as a
 * non-serialized `detail` so a job that fails on it can say WHY.
 */
export function dbErr(error: unknown): ErrorResult<string> {
	return errWithDetail(friendlyDbError(error), dbErrorDetail(error));
}

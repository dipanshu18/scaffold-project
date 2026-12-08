import { describe, expect, test } from "bun:test";
import { dbErr, dbErrorDetail, friendlyDbError, isPgUniqueViolation } from "./errors";
import { NOTE_TITLE_TAKEN } from "./services/note.pure";

/** The shape Drizzle throws: a wrapper whose `cause` is the driver's PostgreSQL error. */
function queryError(cause: Record<string, unknown>): Error {
	return new Error("Failed query: insert into note …\nparams: secret-title", { cause });
}

const duplicateTitle = queryError({
	errno: "23505",
	message: "duplicate key value violates unique constraint",
	constraint: "note_workspace_title_uidx",
	table: "note",
	detail: "Key (title)=(secret-title) already exists.",
});

describe("friendlyDbError", () => {
	test("a known constraint gets its domain message", () => {
		expect(friendlyDbError(duplicateTitle)).toBe(NOTE_TITLE_TAKEN);
	});

	test("an unknown constraint falls back to the message for its code", () => {
		expect(friendlyDbError(queryError({ errno: "23503", constraint: "other_fk" }))).toBe(
			"This operation references a record that doesn't exist"
		);
	});

	test("anything else is the generic fallback — never the raw driver text", () => {
		expect(friendlyDbError(new Error("connect ECONNREFUSED 127.0.0.1:5432"))).toBe(
			"Something went wrong. Please try again."
		);
	});
});

describe("dbErr", () => {
	test("keeps the cause for logs without the query's parameters or row detail", () => {
		const result = dbErr(duplicateTitle);
		expect(result.error).toBe(NOTE_TITLE_TAKEN);
		expect(result.detail).toContain("pg 23505");
		expect(result.detail).toContain("constraint=note_workspace_title_uidx");
		expect(dbErrorDetail(duplicateTitle)).not.toContain("secret-title");
		expect(JSON.stringify(result)).not.toContain("23505");
	});
});

describe("isPgUniqueViolation", () => {
	test("narrows by constraint name and never guesses", () => {
		expect(isPgUniqueViolation(duplicateTitle)).toBe(true);
		expect(isPgUniqueViolation(duplicateTitle, ["note_workspace_title_uidx"])).toBe(true);
		expect(isPgUniqueViolation(duplicateTitle, ["some_other_uidx"])).toBe(false);
		expect(isPgUniqueViolation(queryError({ errno: "23503" }))).toBe(false);
	});
});

import { describe, expect, test } from "bun:test";
import { isVisibleNoteStatus, NOTE_STATUS_LABELS, NOTE_STATUSES } from "./note.pure";

describe("note statuses", () => {
	test("every status has a label", () => {
		expect(Object.keys(NOTE_STATUS_LABELS).sort()).toEqual([...NOTE_STATUSES].sort());
	});

	test("a soft-deleted note is the only invisible one", () => {
		expect(NOTE_STATUSES.filter((status) => !isVisibleNoteStatus(status))).toEqual(["DELETED"]);
	});
});

import { describe, expect, test } from "bun:test";
import { noteTitleKey, toNoteView } from "./notes.pure";

describe("toNoteView", () => {
	test("serialises the date as ISO-8601", () => {
		const row = { id: "n1", title: "Hello", body: "", createdAt: new Date("2026-01-02T03:04:05.000Z") };
		expect(toNoteView(row)).toEqual({ id: "n1", title: "Hello", body: "", createdAt: "2026-01-02T03:04:05.000Z" });
	});
});

describe("noteTitleKey", () => {
	test("ignores case and surrounding whitespace", () => {
		expect(noteTitleKey("  Launch Plan ")).toBe(noteTitleKey("launch plan"));
	});
});

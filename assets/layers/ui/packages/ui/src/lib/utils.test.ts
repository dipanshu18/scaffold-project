import { describe, expect, test } from "bun:test";
import { cn } from "./utils";

describe("cn", () => {
	test("drops falsy values", () => {
		expect(cn("a", false, null, undefined, "b")).toBe("a b");
	});

	test("the LATER conflicting utility wins, so a caller's className overrides a default", () => {
		expect(cn("px-3 py-1", "px-2")).toBe("py-1 px-2");
		expect(cn("bg-primary", "bg-destructive")).toBe("bg-destructive");
	});

	test("keeps utilities from different groups", () => {
		expect(cn("text-sm", "text-muted-foreground")).toBe("text-sm text-muted-foreground");
	});
});

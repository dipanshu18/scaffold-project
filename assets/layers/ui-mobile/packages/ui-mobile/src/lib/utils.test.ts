import { describe, expect, test } from "bun:test";
import { cn } from "./utils";

describe("cn", () => {
	test("keeps the last class in the same Tailwind group", () => {
		expect(cn("px-4", "px-2")).toBe("px-2");
	});

	test("drops falsy conditionals", () => {
		expect(cn("flex", false && "hidden", undefined, "gap-2")).toBe("flex gap-2");
	});

	test("merges caller classes over a component's defaults", () => {
		expect(cn("rounded-xl bg-primary p-4", "p-2")).toBe("rounded-xl bg-primary p-2");
	});
});

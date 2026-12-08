import { describe, expect, test } from "bun:test";
import { rooms } from "./events";

describe("rooms", () => {
	test("namespaces a room by its kind and id", () => {
		expect(rooms.user("user_1")).toBe("user:user_1");
		expect(rooms.organization("org_1")).toBe("org:org_1");
	});

	test("refuses an id that could forge another room or a Redis key", () => {
		for (const id of ["", "a:b", "user 1", "a/b", "../x", "x".repeat(129)]) {
			expect(() => rooms.user(id)).toThrow(/Invalid realtime room id/);
		}
	});
});

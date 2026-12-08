import { describe, expect, test } from "bun:test";
import { checkBunVersion, pinnedBunVersion } from "./check-bun-version";

describe("pinnedBunVersion", () => {
	test("reads the version out of packageManager", () => {
		expect(pinnedBunVersion({ packageManager: "bun@1.4.2" })).toBe("1.4.2");
	});

	test("is null when packageManager is missing or not bun", () => {
		expect(pinnedBunVersion({})).toBeNull();
		expect(pinnedBunVersion({ packageManager: "pnpm@9.0.0" })).toBeNull();
	});
});

describe("checkBunVersion", () => {
	test("the pinned version passes", () => {
		expect(checkBunVersion("1.4.2", "1.4.2")).toEqual({ kind: "ok" });
	});

	test("an older patch fails and says to upgrade", () => {
		const result = checkBunVersion("1.4.1", "1.4.2");
		expect(result.kind).toBe("fail");
		if (result.kind === "fail") {
			expect(result.message).toContain("bun upgrade");
			expect(result.message).toContain("1.4.2");
		}
	});

	test("an older minor fails", () => {
		expect(checkBunVersion("1.3.14", "1.4.2").kind).toBe("fail");
	});

	test("a newer minor or major fails too — CI would run different code", () => {
		expect(checkBunVersion("1.5.0", "1.4.2").kind).toBe("fail");
		expect(checkBunVersion("2.0.0", "1.4.2").kind).toBe("fail");
	});

	test("a newer patch of the pinned minor only warns", () => {
		const result = checkBunVersion("1.4.3", "1.4.2");
		expect(result.kind).toBe("warn");
	});

	test("a canary/prerelease suffix compares on its release part", () => {
		expect(checkBunVersion("1.4.2-canary.1+abc", "1.4.2")).toEqual({ kind: "ok" });
	});

	test("an unparseable version fails rather than passing silently", () => {
		expect(checkBunVersion("garbage", "1.4.2").kind).toBe("fail");
	});
});

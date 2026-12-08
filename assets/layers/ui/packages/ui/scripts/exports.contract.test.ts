/**
 * The exports map IS the folder.
 *
 * Apps import `@scope/ui/<component>`, which resolves only through package.json
 * `exports`. A component added without regenerating the map typechecks inside this
 * package and then fails to resolve in every app; one deleted without regenerating
 * leaves a subpath pointing at nothing. Neither is visible here without this test.
 */
import { describe, expect, test } from "bun:test";
import { buildExports, componentFiles } from "./gen-exports";

/** Bun has no path module: a file URL resolves `..` and normalizes the separators. */
const ROOT = Bun.fileURLToPath(new URL("..", import.meta.url)).replace(/\/+$/, "");

async function readManifest(): Promise<{ exports: Record<string, string> }> {
	return (await Bun.file(`${ROOT}/package.json`).json()) as { exports: Record<string, string> };
}

describe("exports map", () => {
	test("finds the components it is meant to guard", async () => {
		expect((await componentFiles()).length).toBeGreaterThanOrEqual(10);
	});

	test("matches the folder — run `bun run --filter @__SCOPE__/ui gen-exports` if not", async () => {
		expect((await readManifest()).exports).toEqual(buildExports(await componentFiles()));
	});

	test("every subpath points at a file that exists", async () => {
		const missing: string[] = [];
		for (const target of Object.values((await readManifest()).exports)) {
			if (!(await Bun.file(`${ROOT}/${target}`).exists())) missing.push(target);
		}
		expect(missing).toEqual([]);
	});

	test("never publishes a test or a barrel", () => {
		const keys = Object.keys(buildExports(["button.tsx", "button.test.tsx", "conventions.contract.test.ts"]));
		expect(keys).toContain("./button");
		expect(keys.some((key) => key.includes("test"))).toBe(false);
		expect(keys).not.toContain(".");
	});
});

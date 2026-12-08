/**
 * `*.pure.ts` files — and so the `./pure` entry — stay browser-safe.
 *
 * Web and mobile bundles import them. One runtime import of drizzle, the client or a
 * schema module from a pure file drags the database driver (and every side-effecting
 * `pgTable` call) into those bundles, and nothing fails until a bundler does. The
 * risk is an import that does not exist yet, so this scans the source.
 */
import { describe, expect, test } from "bun:test";

/** Runtime imports only: `import type …` erases and is always allowed. */
const RUNTIME_IMPORT = /^\s*(?:import|export)\s+(?!type\b)[^;]*?\bfrom\s+["']([^"']+)["']/gm;
const ALLOWED_PACKAGES = new Set(["zod"]);

function isAllowed(specifier: string): boolean {
	if (specifier.startsWith(".")) return /\.pure$/.test(specifier);
	return ALLOWED_PACKAGES.has(specifier);
}

async function pureFiles(): Promise<string[]> {
	const files: string[] = [];
	for await (const path of new Bun.Glob("**/*.pure.ts").scan({ cwd: import.meta.dir, onlyFiles: true }))
		files.push(path);
	return files;
}

describe("pure entry contract", () => {
	test("finds the pure files it is meant to guard", async () => {
		expect((await pureFiles()).length).toBeGreaterThanOrEqual(1);
	});

	test("a pure file imports only other pure files and allow-listed packages", async () => {
		const offenders: string[] = [];
		for (const path of await pureFiles()) {
			const source = await Bun.file(`${import.meta.dir}/${path}`).text();
			for (const [, specifier] of source.matchAll(RUNTIME_IMPORT)) {
				if (specifier && !isAllowed(specifier)) offenders.push(`${path} imports "${specifier}"`);
			}
		}
		expect(offenders, "move the server-only code to a non-pure sibling, or use `import type`").toEqual([]);
	});

	test("the ./pure entry re-exports pure files only", async () => {
		const source = await Bun.file(`${import.meta.dir}/pure.ts`).text();
		const specifiers = [...source.matchAll(RUNTIME_IMPORT)].map(([, specifier]) => specifier);
		expect(specifiers.length).toBeGreaterThanOrEqual(1);
		for (const specifier of specifiers) expect(specifier).toMatch(/\.pure$/);
	});
});

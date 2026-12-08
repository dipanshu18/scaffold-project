/**
 * Every Redis connection is built by `@__SCOPE__/redis`.
 *
 * The failure this prevents is invisible locally: a client built by hand with
 * `ioredis`'s defaults connects on an IPv4-only local Docker network and then fails
 * every command on a platform whose private network is IPv6-only. It also drifts from
 * the per-use retry policy (`cache` must fail fast, a queue must wait). Both are
 * decided in `connection.ts`, so the only safe rule is that nothing else imports the
 * driver.
 *
 * This is a CONTRACT TEST: it asserts a property of the repository, not of a function.
 */
import { beforeAll, describe, expect, test } from "bun:test";

/** Bun has no path module: a file URL resolves `..` and normalizes the separators. */
const ROOT = Bun.fileURLToPath(new URL("../../..", import.meta.url)).replace(/\/+$/, "");
/** The package that OWNS the driver. Everything else consumes the wrapper. */
const OWNER = "packages/redis";
/** Source patterns only: a glob never descends into `node_modules`, `dist` or `generated`. */
const PATTERNS = [
	"apps/*/src/**/*.ts",
	"apps/*/src/**/*.tsx",
	"apps/*/scripts/**/*.ts",
	"packages/*/src/**/*.ts",
	"packages/*/src/**/*.tsx",
	"packages/*/scripts/**/*.ts",
	"scripts/**/*.ts",
];

type Source = { path: string; text: string };
let sources: Source[] = [];

beforeAll(async () => {
	const paths = new Set<string>();
	for (const pattern of PATTERNS) {
		for await (const path of new Bun.Glob(pattern).scan({ cwd: ROOT, onlyFiles: true })) paths.add(path);
	}
	sources = await Promise.all(
		[...paths].map(async (path) => ({ path, text: await Bun.file(`${ROOT}/${path}`).text() }))
	);
});

function importsDriver(text: string): boolean {
	// `from "ioredis"`, `import "ioredis"`, `require("ioredis")` and type-only imports.
	return /(?:from|import|require\s*\()\s*["']ioredis["']/.test(text);
}

describe("one Redis driver import", () => {
	test("finds sources to scan", () => {
		expect(sources.length).toBeGreaterThan(5);
	});

	test("only packages/redis imports ioredis", () => {
		const offenders = sources
			.filter((source) => !source.path.startsWith(`${OWNER}/`))
			.filter((source) => importsDriver(source.text))
			.map((source) => source.path);
		expect(offenders, "use @__SCOPE__/redis/client or @__SCOPE__/redis/connection").toEqual([]);
	});

	test("packages/redis is where the driver actually is, so this test can fail", () => {
		const ownerSources = sources.filter((source) => source.path.startsWith(`${OWNER}/`));
		expect(ownerSources.some((source) => importsDriver(source.text))).toBe(true);
	});
});

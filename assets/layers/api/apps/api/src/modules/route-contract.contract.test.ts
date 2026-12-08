/**
 * Every route declares `response:` and `detail:`.
 *
 * `response:` is what types the generated client AND what validates/strips the
 * payload at runtime; `detail:` is what makes the route legible in the OpenAPI spec.
 * A route without them still works, so nothing but this test would notice — and
 * the risk is exactly a route that does not exist yet. So it scans the source.
 */
import { describe, expect, test } from "bun:test";

const ROUTE = /\.(?:get|post|put|patch|delete)\(\s*["'`]/g;
const RESPONSE = /\bresponse:/g;
const DETAIL = /\bdetail:/g;

/** Prose in comments must not count as a declaration. */
function stripComments(source: string): string {
	return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

async function routeModules(): Promise<{ path: string; source: string }[]> {
	const modules: { path: string; source: string }[] = [];
	for await (const path of new Bun.Glob("**/*.module.ts").scan({ cwd: import.meta.dir, onlyFiles: true })) {
		modules.push({ path, source: stripComments(await Bun.file(`${import.meta.dir}/${path}`).text()) });
	}
	return modules;
}

describe("route contract", () => {
	// Anti-vacuity: a renamed suffix or a moved folder would otherwise turn the scan into a green no-op.
	test("finds the route modules it is meant to guard", async () => {
		const withRoutes = (await routeModules()).filter(({ source }) => source.match(ROUTE));
		expect(withRoutes.length).toBeGreaterThanOrEqual(1);
	});

	test("every route declares a response schema and OpenAPI detail", async () => {
		const offenders: string[] = [];
		for (const { path, source } of await routeModules()) {
			const routes = source.match(ROUTE)?.length ?? 0;
			if (routes === 0) continue;
			const responses = source.match(RESPONSE)?.length ?? 0;
			const details = source.match(DETAIL)?.length ?? 0;
			if (responses !== routes || details !== routes) {
				offenders.push(`${path}: ${routes} routes, ${responses} response schemas, ${details} details`);
			}
		}
		expect(offenders, "declare `response:` and `detail:` on every route (see lib/response-schemas.ts)").toEqual([]);
	});
});

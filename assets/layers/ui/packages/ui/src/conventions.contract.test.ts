import { beforeAll, describe, expect, test } from "bun:test";

/**
 * The conventions the type system cannot see, enforced over the component folder.
 *
 * Each rule exists because breaking it is invisible here but breaks every consuming app:
 * `packages/ui` must stay reusable (no router/query imports), components must be
 * importable one per file (no barrels), and every root must be addressable by `data-slot`
 * so an app can style around it without a class-name contract.
 */
const COMPONENTS = `${import.meta.dir}/components/ui`;

const allFiles: string[] = [];
let modules: string[] = [];
const sources = new Map<string, string>();

beforeAll(async () => {
	for await (const file of new Bun.Glob("*").scan({ cwd: COMPONENTS })) allFiles.push(file);
	modules = allFiles.filter(
		(file) => /\.tsx?$/.test(file) && !/\.(test|contract\.test|fixtures|mock)\.tsx?$/.test(file)
	);
	for (const file of modules) sources.set(file, await Bun.file(`${COMPONENTS}/${file}`).text());
});

function source(file: string): string {
	return sources.get(file) ?? "";
}

describe("ui conventions", () => {
	test("scans the components it is meant to guard", () => {
		expect(modules.length).toBeGreaterThanOrEqual(10);
	});

	test("has no barrel entry points", () => {
		expect(allFiles.filter((file) => /^index\.tsx?$/.test(file))).toEqual([]);
	});

	test("file names are kebab-case", () => {
		const invalid = allFiles.filter((file) => !/^[a-z0-9]+(-[a-z0-9]+)*(\.[a-z0-9]+)*\.(ts|tsx)$/.test(file));
		expect(invalid).toEqual([]);
	});

	test("every component marks at least one root with data-slot", () => {
		const missing = modules.filter((file) => !source(file).includes("data-slot="));
		expect(missing).toEqual([]);
	});

	test("knows nothing about routing, server data or another icon set", () => {
		const forbidden =
			/from\s+["'](@tanstack\/react-router|@tanstack\/react-query|@[^"']*\/api-client|lucide-react|react-icons|@heroicons\/react)["']/;
		const offenders = modules.filter((file) => forbidden.test(source(file)));
		expect(offenders).toEqual([]);
	});

	test("merges classes through cn(), never clsx or tailwind-merge directly", () => {
		const offenders = modules.filter((file) => /from\s+["'](clsx|tailwind-merge)["']/.test(source(file)));
		expect(offenders).toEqual([]);
	});
});

import { beforeAll, describe, expect, test } from "bun:test";

/**
 * The conventions the type system cannot see.
 *
 * `packages/ui-mobile` is imported by the app, so it must stay free of web-only code
 * (react-dom, a router) and must keep one component per file. Every component also has
 * to accept `className`, or a screen cannot adjust spacing without forking it.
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

describe("ui-mobile conventions", () => {
	test("scans the components it is meant to guard", () => {
		expect(modules.length).toBeGreaterThanOrEqual(5);
	});

	test("has no barrel entry points", () => {
		expect(allFiles.filter((file) => /^index\.tsx?$/.test(file))).toEqual([]);
	});

	test("file names are kebab-case", () => {
		const invalid = allFiles.filter((file) => !/^[a-z0-9]+(-[a-z0-9]+)*(\.[a-z0-9]+)*\.(ts|tsx)$/.test(file));
		expect(invalid).toEqual([]);
	});

	test("every component accepts className", () => {
		const missing = modules.filter((file) => !source(file).includes("className"));
		expect(missing).toEqual([]);
	});

	test("knows nothing about the web or a router", () => {
		const forbidden = /from\s+["'](react-dom|next\/|@tanstack\/react-router|@[^"']*\/ui)["']/;
		const offenders = modules.filter((file) => forbidden.test(source(file)));
		expect(offenders).toEqual([]);
	});

	test("merges classes through cn(), never clsx or tailwind-merge directly", () => {
		const offenders = modules.filter((file) => /from\s+["'](clsx|tailwind-merge)["']/.test(source(file)));
		expect(offenders).toEqual([]);
	});
});

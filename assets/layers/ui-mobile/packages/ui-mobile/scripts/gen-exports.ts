#!/usr/bin/env bun
/**
 * Rewrites package.json `exports` from the folders, so the map can never drift from
 * what exists: one subpath per component (`@scope/ui-mobile/button`), no barrel.
 *
 *   bun run --filter @__SCOPE__/ui-mobile gen-exports
 *
 * Run it after adding or removing a component. `exports.contract.test.ts` fails the
 * build when the committed map and the folder disagree.
 */
/** Bun has no path module: a file URL resolves `..` and normalizes the separators. */
const ROOT = Bun.fileURLToPath(new URL("..", import.meta.url)).replace(/\/+$/, "");

/** Entry points that are not components. */
const FIXED_EXPORTS: Record<string, string> = {
	"./styles.css": "./src/styles/global.css",
	"./lib/utils": "./src/lib/utils.ts",
};

function isComponentModule(file: string): boolean {
	return /\.tsx?$/.test(file) && !/\.(test|contract\.test|fixtures|mock)\.tsx?$/.test(file);
}

/** The exports map for a list of file names in `src/components/ui`. Pure, so the contract test can call it. */
export function buildExports(componentFiles: string[]): Record<string, string> {
	const components = componentFiles
		.filter(isComponentModule)
		.sort()
		.map((file) => [`./${file.replace(/\.tsx?$/, "")}`, `./src/components/ui/${file}`] as const);
	return { ...FIXED_EXPORTS, ...Object.fromEntries(components) };
}

/** The folder, read with Bun's glob. */
export async function componentFiles(): Promise<string[]> {
	const files: string[] = [];
	for await (const file of new Bun.Glob("*").scan({ cwd: `${ROOT}/src/components/ui` })) files.push(file);
	return files;
}

if (import.meta.main) {
	const path = `${ROOT}/package.json`;
	const pkg = (await Bun.file(path).json()) as Record<string, unknown>;
	pkg.exports = buildExports(await componentFiles());
	await Bun.write(path, `${JSON.stringify(pkg, null, "\t")}\n`);
	console.log(`exports: ${Object.keys(pkg.exports as object).length} entries written to package.json`);
}

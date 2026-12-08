/**
 * Every template this skill ships is Bun-only.
 *
 * The foundation ships the same rule as a contract test for a GENERATED repo, but that
 * test only sees the repo it runs in. A template can introduce `npx` (or `node`) and the
 * skill would keep scaffolding it happily, in a workflow step or a Dockerfile where the
 * generated repo's package-script test never looks. This test scans the templates
 * themselves, so the bad line fails here before it can be copied anywhere.
 *
 * The forbidden list is pinned: `npx` and `node` are the two that quietly reappear
 * (a generator's README, a one-line CI fix), so removing either from the guard is
 * itself a failure. The `node:` rule has no exceptions either: `Bun.file`, `Bun.write`,
 * `Bun.Glob` and `Bun.fileURLToPath` cover every builtin the templates need, and a path
 * is built from `import.meta.url` rather than imported from `node:path`.
 */
import { describe, expect, test } from "bun:test";
import { FOREIGN_TOOL, FOREIGN_TOOLS, foreignCommands } from "../assets/foundation/scripts/bun-only.pure";

/** Bun has no path module: a file URL resolves `..` and normalizes the separators. */
const ROOT = Bun.fileURLToPath(new URL("..", import.meta.url)).replace(/\/+$/, "");
const ASSETS = `${ROOT}/assets`;
const NODE_BUILTIN = /(?:from|import|require\s*\()\s*["']node:[^"']+["']/;

/** A template path relative to the skill root. */
const relative = (path: string): string => path.slice(ROOT.length + 1);

/**
 * Every file in the templates, read with Bun's glob. `dot: true` is load-bearing:
 * `.github/`, `.agents/` and `.claude/` are behind a dot, and a plain glob skips all
 * three — including every workflow this test exists to guard. Finder droppings are not
 * templates.
 */
async function templateFiles(): Promise<string[]> {
	const paths: string[] = [];
	for await (const path of new Bun.Glob("**/*").scan({ cwd: ASSETS, onlyFiles: true, dot: true })) {
		if (path.split("/").pop() === ".DS_Store") continue;
		paths.push(`${ASSETS}/${path}`);
	}
	return paths;
}

const templates = await templateFiles();
const packageJson = templates.filter((path) => path.endsWith("package.json"));
const commandFiles = templates.filter((path) => /\.ya?ml$/.test(path) || path.endsWith("Dockerfile"));
const sourceFiles = templates.filter((path) => /\.tsx?$/.test(path));

describe("templates are Bun-only", () => {
	test("finds the files it is meant to guard", () => {
		expect(packageJson.length).toBeGreaterThan(10);
		expect(commandFiles.length).toBeGreaterThan(5);
		expect(sourceFiles.length).toBeGreaterThan(50);
	});

	test("the forbidden list still includes npx and node", () => {
		for (const tool of ["npm", "npx", "pnpm", "pnpx", "yarn", "node"]) expect([...FOREIGN_TOOLS]).toContain(tool);
	});

	test("no package script invokes another package manager or runtime", async () => {
		const offenders: string[] = [];
		for (const path of packageJson) {
			const pkg = (await Bun.file(path).json()) as { scripts?: Record<string, string> };
			for (const [name, command] of Object.entries(pkg.scripts ?? {})) {
				if (FOREIGN_TOOL.test(command)) offenders.push(`${relative(path)} › ${name}: ${command}`);
			}
		}
		expect(offenders, "use bun / bunx").toEqual([]);
	});

	test("no workflow, hook fragment or Dockerfile invokes one", async () => {
		const offenders: string[] = [];
		for (const path of commandFiles) {
			for (const { where, command } of foreignCommands(relative(path), await Bun.file(path).text())) {
				offenders.push(`${where}: ${command.trim()}`);
			}
		}
		expect(offenders, "use bun / bunx").toEqual([]);
	});

	test("no template imports a node: builtin", async () => {
		const offenders: string[] = [];
		for (const path of sourceFiles) {
			if (NODE_BUILTIN.test(await Bun.file(path).text())) offenders.push(relative(path));
		}
		expect(offenders, "use Bun.file / Bun.write / Bun.Glob / Bun.fileURLToPath").toEqual([]);
	});
});

/**
 * Bun is the only runtime and package manager in this repo.
 *
 * Two ways that quietly stops being true, both invisible until something behaves
 * differently in CI than locally:
 *
 * 1. A script reaches for npm / npx / pnpm / yarn / node — a second package manager
 *    resolves its own versions, a second runtime has its own semantics.
 * 2. A workflow step, prek hook or Dockerfile reaches for one, where the package-script
 *    test below never looks.
 *
 * 3. A JavaScript CLI (tsc, drizzle-kit, vite, …) is run by name. Its shebang says
 *    `#!/usr/bin/env node`, so `bun run` hands it to Node unless told otherwise. The
 *    root bunfig.toml's `[run] bun = true` only applies to commands run from the root;
 *    turbo runs package scripts from each package's folder, so they must say
 *    `bun --bun <cli>` (or `bunx --bun <cli>`) themselves.
 *
 * A CLI that genuinely cannot run on Bun goes in NODE_REQUIRED with the reason.
 */
import { describe, expect, test } from "bun:test";
import { FOREIGN_TOOL, foreignCommands } from "./bun-only.pure";

/** Bun has no path module: a file URL resolves `..` and normalizes the separators. */
const ROOT = Bun.fileURLToPath(new URL("..", import.meta.url)).replace(/\/+$/, "");

/** JavaScript CLIs with a `node` shebang that this repo's templates run. */
const JS_CLIS = ["tsc", "drizzle-kit", "openapi-typescript", "vite", "evalite"];

/** CLI → why it must stay on Node. Empty is the goal. */
const NODE_REQUIRED: Record<string, string> = {};

type PackageJson = { scripts?: Record<string, string> };

/** Every workspace manifest. `Bun.Glob` yields only files that exist. */
async function packageJsons(): Promise<string[]> {
	const paths = ["package.json"];
	for (const pattern of ["apps/*/package.json", "packages/*/package.json"]) {
		for await (const path of new Bun.Glob(pattern).scan({ cwd: ROOT })) paths.push(path);
	}
	return paths;
}

async function scripts(): Promise<{ where: string; command: string }[]> {
	const all: { where: string; command: string }[] = [];
	for (const path of await packageJsons()) {
		const pkg = (await Bun.file(`${ROOT}/${path}`).json()) as PackageJson;
		for (const [name, command] of Object.entries(pkg.scripts ?? {})) all.push({ where: `${path} › ${name}`, command });
	}
	return all;
}

/** True when `cli` appears as a command that is not preceded by `--bun`. */
export function runsOnNode(command: string, cli: string): boolean {
	const invocation = new RegExp(`(^|[\\s;&|(])((?:bunx|bun)\\s+--bun\\s+)?${cli.replace("-", "\\-")}(?=\\s|$)`, "g");
	for (const match of command.matchAll(invocation)) if (!match[2]) return true;
	return false;
}

describe("bun-only contract", () => {
	test("finds the package scripts it is meant to guard", async () => {
		expect((await scripts()).length).toBeGreaterThanOrEqual(5);
	});

	test("no script uses another package manager or runtime", async () => {
		const offenders = (await scripts()).filter(({ command }) => FOREIGN_TOOL.test(command)).map(({ where }) => where);
		expect(offenders, "use bun / bunx instead").toEqual([]);
	});

	test("JavaScript CLIs run on Bun", async () => {
		const offenders: string[] = [];
		for (const { where, command } of await scripts()) {
			for (const cli of JS_CLIS) {
				if (!(cli in NODE_REQUIRED) && runsOnNode(command, cli)) offenders.push(`${where}: ${cli}`);
			}
		}
		expect(offenders, "prefix the CLI with `bun --bun` (or `bunx --bun`)").toEqual([]);
	});

	test("the detector itself", () => {
		expect(runsOnNode("tsc --noEmit", "tsc")).toBe(true);
		expect(runsOnNode("bun --bun tsc --noEmit", "tsc")).toBe(false);
		expect(runsOnNode("bunx --bun drizzle-kit generate", "drizzle-kit")).toBe(false);
		expect(runsOnNode("bun run typegen && tsc --noEmit", "tsc")).toBe(true);
		expect(runsOnNode("biome check ./src", "tsc")).toBe(false);
		expect(FOREIGN_TOOL.test("npx expo export")).toBe(true);
		expect(FOREIGN_TOOL.test("bun scripts/node-helpers.ts")).toBe(false);
	});
});

/** Every workflow, action and hook file: the places a `run:`/`entry:` command can live. */
async function yamlSources(): Promise<string[]> {
	const paths: string[] = [];
	if (await Bun.file(`${ROOT}/.pre-commit-config.yaml`).exists()) paths.push(".pre-commit-config.yaml");
	for await (const file of new Bun.Glob("*.yml").scan({ cwd: `${ROOT}/.github/workflows` })) {
		paths.push(`.github/workflows/${file}`);
	}
	for await (const file of new Bun.Glob("*/action.yml").scan({ cwd: `${ROOT}/.github/actions` })) {
		paths.push(`.github/actions/${file}`);
	}
	return paths;
}

/** Every workspace Dockerfile: `RUN`, `CMD` and `ENTRYPOINT` are commands too. */
async function dockerfiles(): Promise<string[]> {
	const paths: string[] = [];
	for (const pattern of ["apps/*/Dockerfile", "packages/*/Dockerfile"]) {
		for await (const path of new Bun.Glob(pattern).scan({ cwd: ROOT })) paths.push(path);
	}
	return paths;
}

describe("Bun-only beyond package scripts", () => {
	test("no workflow, hook or action runs another package manager or runtime", async () => {
		const offenders: string[] = [];
		for (const path of await yamlSources()) {
			const text = await Bun.file(`${ROOT}/${path}`).text();
			for (const { where, command } of foreignCommands(path, text)) offenders.push(`${where}: ${command.trim()}`);
		}
		expect(offenders, "use bun / bunx").toEqual([]);
	});

	test("no Dockerfile RUN/CMD/ENTRYPOINT runs another package manager or runtime", async () => {
		const offenders: string[] = [];
		for (const path of await dockerfiles()) {
			const text = await Bun.file(`${ROOT}/${path}`).text();
			for (const { where, command } of foreignCommands(path, text)) offenders.push(`${where}: ${command.trim()}`);
		}
		expect(offenders, "use bun / bunx").toEqual([]);
	});

	test("the command parser covers block scalars and Dockerfile instructions", () => {
		expect(
			foreignCommands("ci.yml", "jobs:\n  x:\n    steps:\n      - run: |\n          npx expo export\n")
		).toHaveLength(1);
		expect(foreignCommands("Dockerfile", "FROM x\nRUN npm install\n")).toHaveLength(1);
		// Not a command: an env var name and a path containing the word.
		expect(foreignCommands("Dockerfile", "ENV NODE_ENV=production\n")).toHaveLength(0);
		expect(foreignCommands("ci.yml", "      - run: bun scripts/node-helpers.ts\n")).toHaveLength(0);
	});
});

/**
 * File I/O is Bun's, not Node's.
 *
 * `Bun.file` / `Bun.write` / `Bun.Glob` / `Bun.fileURLToPath` cover everything the
 * templates need, and none of them loads a Node compatibility layer. There is NO
 * exception for `node:path`: Bun ships no path module, so a path is built from
 * `import.meta.url` — `new URL("../x", import.meta.url)` resolves `..` and normalizes
 * separators — and then converted once with `Bun.fileURLToPath`.
 */
describe("Bun-native file I/O", () => {
	const PATTERNS = [
		// Workspace roots too: `drizzle.config.ts` and friends are not under src/ or scripts/.
		"apps/*/*.ts",
		"packages/*/*.ts",
		"apps/*/src/**/*.ts",
		"apps/*/src/**/*.tsx",
		"apps/*/scripts/**/*.ts",
		"packages/*/src/**/*.ts",
		"packages/*/src/**/*.tsx",
		"packages/*/scripts/**/*.ts",
		"scripts/**/*.ts",
	];
	const NODE_BUILTIN = /(?:from|import|require\s*\()\s*["']node:[^"']+["']/;

	test("no source imports a node: builtin", async () => {
		const offenders: string[] = [];
		for (const pattern of PATTERNS) {
			for await (const path of new Bun.Glob(pattern).scan({ cwd: ROOT, onlyFiles: true })) {
				if (NODE_BUILTIN.test(await Bun.file(`${ROOT}/${path}`).text())) offenders.push(path);
			}
		}
		expect(offenders, "use Bun.file / Bun.write / Bun.Glob / Bun.fileURLToPath").toEqual([]);
	});
});

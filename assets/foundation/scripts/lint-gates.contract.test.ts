/**
 * Every place a lint warning can be caught must fail on it.
 *
 * Biome reports some rules as WARNINGS and `biome check` exits 0 on warnings, so a
 * catch point without `--error-on-warnings` lets them land with CI green. This test
 * fails the build if any catch point loses that flag, if CI loses the whole-repo
 * `biome ci` gate (the one that still sees a `--no-verify` commit and files outside
 * every package's `src/`), or if local and CI can drift onto different Biome/Bun
 * versions.
 *
 * This is a CONTRACT TEST: it asserts a property of the repository itself rather
 * than of a function. Add one whenever a rule is load-bearing and nothing in the
 * type system or linter would notice it being dropped.
 */
import { describe, expect, test } from "bun:test";
import { pinnedBunVersion } from "./check-bun-version";

/** Bun has no path module: a file URL resolves `..` and normalizes the separators. */
const ROOT = Bun.fileURLToPath(new URL("..", import.meta.url)).replace(/\/+$/, "");
const WARNINGS_FLAG = "--error-on-warnings";
const WHOLE_REPO_CI = /\bbiome ci --error-on-warnings \.(?=[\s'"]|$)/;
const EXACT_SEMVER = /^\d+\.\d+\.\d+$/;

type PackageJson = {
	name?: string;
	packageManager?: string;
	scripts?: Record<string, string>;
	workspaces?: { catalogs?: Record<string, Record<string, string>> };
};

type WorkflowStep = { run?: string; uses?: string; with?: Record<string, string> };
type MatrixLeg = { task?: string; run?: string };
type Workflow = {
	jobs: Record<string, { steps: WorkflowStep[]; strategy?: { matrix?: { include?: MatrixLeg[] } } }>;
};
type CompositeAction = { runs: { steps: WorkflowStep[] } };
type PrekHook = { id: string; entry: string; stages?: string[] };
type PrekConfig = { default_install_hook_types?: string[]; repos: { hooks: PrekHook[] }[] };

async function readJson<T>(path: string): Promise<T> {
	return (await Bun.file(`${ROOT}/${path}`).json()) as T;
}

async function readYaml<T>(path: string): Promise<T> {
	return Bun.YAML.parse(await Bun.file(`${ROOT}/${path}`).text()) as T;
}

/** Every workspace manifest. `Bun.Glob` yields only files that exist, so no `exists` check. */
async function workspacePackageJsons(): Promise<string[]> {
	const paths = ["package.json"];
	for (const pattern of ["apps/*/package.json", "packages/*/package.json"]) {
		for await (const path of new Bun.Glob(pattern).scan({ cwd: ROOT })) paths.push(path);
	}
	return paths;
}

describe("lint gates fail on warnings", () => {
	test("every workspace biome `check` script passes --error-on-warnings", async () => {
		const offenders: string[] = [];
		for (const path of await workspacePackageJsons()) {
			const check = (await readJson<PackageJson>(path)).scripts?.check;
			if (check?.includes("biome") && !check.includes(WARNINGS_FLAG)) offenders.push(`${path}: ${check}`);
		}
		expect(offenders).toEqual([]);
	});

	test("every biome invocation in the pre-commit hook passes --error-on-warnings", async () => {
		const hook = await Bun.file(`${ROOT}/scripts/pre-commit-biome.ts`).text();
		const invocations = hook.split("\n").filter((line) => line.includes("$`bun x biome check"));
		// The --write pass AND the recheck: a warning-only file exits 0 from the first
		// pass otherwise, and the recheck never runs.
		expect(invocations.length).toBe(2);
		for (const line of invocations) expect(line).toContain(WARNINGS_FLAG);
	});

	test("CI's check job runs the whole-repo `biome ci --error-on-warnings .`", async () => {
		// `check` is a leg of the `tasks` matrix, whose step runs `${{ matrix.run }}`,
		// so the command lives on the leg rather than on a step.
		const ci = await readYaml<Workflow>(".github/workflows/ci.yml");
		const check = ci.jobs.tasks?.strategy?.matrix?.include?.find((leg) => leg.task === "check");
		expect(WHOLE_REPO_CI.test(check?.run ?? "")).toBe(true);
		// biome-ignore lint/suspicious/noTemplateCurlyInString: a GitHub Actions expression, not a JS template.
		expect(ci.jobs.tasks?.steps.some((step) => step.run === "${{ matrix.run }}")).toBe(true);
	});

	test("the pre-push hook runs the whole-repo biome ci and the Bun version guard", async () => {
		const prek = await readYaml<PrekConfig>(".pre-commit-config.yaml");
		const prePush = prek.repos.flatMap((repo) => repo.hooks).filter((hook) => hook.stages?.includes("pre-push"));
		expect(prePush.some((hook) => WHOLE_REPO_CI.test(hook.entry))).toBe(true);
		expect(prePush.some((hook) => hook.entry.includes("scripts/check-bun-version.ts"))).toBe(true);
	});

	test("`prek install` installs the pre-push shim, not just pre-commit", async () => {
		// Without this, prek only installs pre-commit and every pre-push hook
		// (typecheck included) silently never runs.
		const prek = await readYaml<PrekConfig>(".pre-commit-config.yaml");
		expect(prek.default_install_hook_types).toEqual(expect.arrayContaining(["pre-commit", "pre-push"]));
	});
});

describe("local and CI run the same toolchain", () => {
	test("biome is pinned to an exact version in the catalog", async () => {
		const root = await readJson<PackageJson>("package.json");
		expect(root.workspaces?.catalogs?.general?.["@biomejs/biome"]).toMatch(EXACT_SEMVER);
	});

	test("CI's setup action installs the Bun version packageManager pins", async () => {
		const pinned = pinnedBunVersion(await readJson<PackageJson>("package.json"));
		expect(pinned).toMatch(EXACT_SEMVER);
		const setup = await readYaml<CompositeAction>(".github/actions/setup/action.yml");
		const setupBun = setup.runs.steps.find((step) => step.uses?.startsWith("oven-sh/setup-bun"));
		expect(String(setupBun?.with?.["bun-version"])).toBe(pinned ?? "");
	});
});

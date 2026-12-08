#!/usr/bin/env bun
/**
 * Lays down a monorepo from this skill's templates.
 *
 *   NEW repo — the foundation (tooling, hooks, CI, guard scripts, base packages),
 *   optionally with layers:
 *     bun <skill>/scripts/scaffold.ts --name acme-platform [--scope acme] [--dir ./acme-platform]
 *                                     [--description "…"] [--with api-client,db] [--dry-run]
 *
 *   ADD layers to a repo this script created:
 *     bun <skill>/scripts/scaffold.ts --add db [--dir .] [--dry-run]
 *
 *   List the layers:
 *     bun <skill>/scripts/scaffold.ts --list
 *
 * Deterministic on purpose: the same template every time, so the things that are easy
 * to get subtly wrong (hook stages, lint flags, the CI aggregate gate, the error
 * contract) are copied from a version that was verified green rather than rewritten
 * from memory.
 *
 * It never overwrites: if any file it would write already exists, it lists them and
 * exits without touching anything. How a layer is described — and how to author one —
 * is in references/layer-authoring.md.
 */
/** Bun has no path module: a file URL resolves `..` and normalizes the separators. */
const ASSETS = Bun.fileURLToPath(new URL("../assets", import.meta.url)).replace(/\/+$/, "");
const FOUNDATION = `${ASSETS}/foundation`;
const LAYERS = `${ASSETS}/layers`;
/** Files inside a layer folder that describe the layer rather than being copied. */
const LAYER_META = new Set(["layer.json"]);
const LAYER_META_DIR = "_scaffold";
/** Written at the root of every scaffolded repo: which layers it has, so `--add` never adds one twice. */
const STATE_FILE = ".scaffold.json";
/** Must match `minimumReleaseAge` in the template's bunfig.toml, plus a margin for clock skew. */
const MIN_RELEASE_AGE_MS = (259_200 + 3_600) * 1000;

const VERSION_PLACEHOLDERS = {
	"@biomejs/biome": "__V_BIOME__",
	"@j178/prek": "__V_PREK__",
	"@types/bun": "__V_TYPES_BUN__",
	turbo: "__V_TURBO__",
	typescript: "__V_TYPESCRIPT__",
	zod: "__V_ZOD__",
} as const;
type VersionKey = keyof typeof VERSION_PLACEHOLDERS;

/**
 * Majors this template must not move past yet, with the reason. Remove an entry once
 * the reason is gone — the cap is a known limitation, not a preference.
 */
const MAX_MAJOR: Partial<Record<VersionKey, { major: number; reason: string }>> = {
	typescript: {
		major: 6,
		reason: "TypeScript 7 is the native compiler and ships no JS compiler API, which codegen tools (openapi-typescript) import",
	},
};

/**
 * Local ports, all offset by one per-project number derived from the project name, so
 * two projects scaffolded on one machine can run side by side. Each base leaves room
 * for 60 projects before it reaches the next.
 */
const PORT_BASES = {
	__PG_PORT__: 54330,
	__REDIS_PORT__: 63330,
	__S3_PORT__: 59100,
	__S3_CONSOLE_PORT__: 59200,
	__API_PORT__: 3100,
	__WORKER_PORT__: 3200,
	__WEB_PORT__: 4100,
} as const;

type TreeEntry = { path: string; comment: string };

export type LayerManifest = {
	description: string;
	requires: string[];
	/** Path whose existence means the repo already has this layer. Defaults to the first apps/ or packages/ folder. */
	presence?: string;
	/** Appended to the root .env.example. */
	envExample?: string;
	/** Text appended to root files (created when missing), e.g. `.gitignore`. */
	append?: Record<string, string>;
	/** Deep-merged into the root package.json (objects merge, arrays union). */
	rootPackage?: Record<string, unknown>;
	/** Deep-merged into other workspaces' package.json files, keyed by path. Skipped when the file does not exist. */
	packageJson?: Record<string, Record<string, unknown>>;
	/** Text inserted on the line(s) before a marker comment in another file. Skipped when the file does not exist. */
	inserts?: { file: string; marker: string; text: string }[];
	/** Lines for the AGENTS.md directory tree. */
	agentsTree?: TreeEntry[];
	/** One bullet for the AGENTS.md Stack section. */
	agentsStack?: string;
	/** Bullets for the AGENTS.md Key Patterns section. */
	agentsPatterns?: string;
	/** Printed after scaffolding: what the person has to do by hand. */
	next?: string[];
};

type Mode =
	| { kind: "list" }
	| { kind: "new"; name: string; scope: string; description: string; layers: string[] }
	| { kind: "add"; layers: string[]; name?: string };

type Options = { mode: Mode; dir: string; dryRun: boolean };

/** One file to write: where it comes from and where it lands, relative to the repo root. */
type PlannedFile = { source: string; path: string };

const KEBAB = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const STABLE = /^(\d+)\.(\d+)\.(\d+)$/;
const PLACEHOLDER = /__[A-Z][A-Z0-9_]*__/;

function fail(message: string): never {
	console.error(`✖ ${message}`);
	process.exit(1);
}

// ── Filesystem (Bun's own APIs: no `node:fs`, no `node:path`) ───────────────────

/** `Bun.file(dir).exists()` is false for a directory, so existence comes from `stat`. */
async function exists(path: string): Promise<boolean> {
	try {
		await Bun.file(path).stat();
		return true;
	} catch {
		return false;
	}
}

async function isDirectory(path: string): Promise<boolean> {
	try {
		return (await Bun.file(path).stat()).isDirectory();
	} catch {
		return false;
	}
}

/**
 * Bun exposes no symlink API, so the one thing it cannot do itself is handed to the
 * operating system: `ln -s` is the call `fs.symlinkSync` makes underneath, without
 * loading a Node shim to make it.
 */
function symlink(target: string, destination: string): void {
	const parent = destination.slice(0, destination.lastIndexOf("/"));
	for (const command of [
		["mkdir", "-p", parent],
		["ln", "-sfn", target, destination],
	]) {
		const result = Bun.spawnSync(command);
		if (result.exitCode !== 0) fail(`${command[0]} failed for ${destination}: ${result.stderr.toString().trim()}`);
	}
}

/** Absolute path with `.`/`..` collapsed — Bun ships no `path.resolve`. */
export function absolutePath(path: string): string {
	const parts: string[] = [];
	for (const part of (path.startsWith("/") ? path : `${process.cwd()}/${path}`).split("/")) {
		if (part === "" || part === ".") continue;
		if (part === "..") parts.pop();
		else parts.push(part);
	}
	return `/${parts.join("/")}`;
}

/** The last segment of a path — Bun ships no `path.basename`. */
function basename(path: string): string {
	return path.slice(path.lastIndexOf("/") + 1) || path;
}

/** A path as the person would type it: relative to the invocation directory when it is inside it. */
function fromCwd(path: string): string {
	const cwd = process.cwd();
	if (path === cwd) return ".";
	return path.startsWith(`${cwd}/`) ? path.slice(cwd.length + 1) : path;
}

function flagValue(args: string[], flag: string): string | undefined {
	const index = args.indexOf(flag);
	if (index === -1) return undefined;
	const value = args[index + 1];
	if (!value || value.startsWith("--")) fail(`${flag} needs a value`);
	return value;
}

function layerList(value: string | undefined): string[] {
	return (value ?? "")
		.split(",")
		.map((layer) => layer.trim())
		.filter(Boolean);
}

function parseArgs(args: string[]): Options {
	const dryRun = args.includes("--dry-run");
	if (args.includes("--list")) return { mode: { kind: "list" }, dir: process.cwd(), dryRun };

	const add = flagValue(args, "--add");
	if (add !== undefined) {
		const name = flagValue(args, "--name");
		return { mode: { kind: "add", layers: layerList(add), name }, dir: absolutePath(flagValue(args, "--dir") ?? "."), dryRun };
	}

	const name = flagValue(args, "--name") ?? fail("--name is required (kebab-case project name, e.g. acme-platform)");
	const scope = (flagValue(args, "--scope") ?? name).replace(/^@/, "");
	if (!KEBAB.test(name)) fail(`--name must be kebab-case (got "${name}")`);
	if (!KEBAB.test(scope)) fail(`--scope must be kebab-case without the @ (got "${scope}")`);
	return {
		mode: {
			kind: "new",
			name,
			scope,
			description: flagValue(args, "--description") ?? `${name} — describe the product in one sentence.`,
			layers: layerList(flagValue(args, "--with")),
		},
		dir: absolutePath(flagValue(args, "--dir") ?? name),
		dryRun,
	};
}

// ── Versions ────────────────────────────────────────────────────────────────────

function compareSemver(a: string, b: string): number {
	const pa = a.split(".").map(Number);
	const pb = b.split(".").map(Number);
	for (let i = 0; i < 3; i++) {
		const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
		if (diff !== 0) return diff;
	}
	return 0;
}

/**
 * Newest STABLE version old enough to pass the install gate. Picking plain `latest`
 * would pin an exact version (Biome) that `bun install` then refuses as too young.
 */
export function pickVersion(time: Record<string, string>, now: number, maxMajor?: number): string | null {
	const eligible = Object.entries(time)
		.filter(([version, published]) => STABLE.test(version) && now - Date.parse(published) >= MIN_RELEASE_AGE_MS)
		.map(([version]) => version)
		.filter((version) => maxMajor === undefined || Number(version.split(".")[0]) <= maxMajor)
		.sort(compareSemver);
	return eligible.at(-1) ?? null;
}

async function resolveVersion(pkg: VersionKey): Promise<string> {
	const response = await fetch(`https://registry.npmjs.org/${pkg.replace("/", "%2F")}`);
	if (!response.ok) throw new Error(`registry answered ${response.status} for ${pkg}`);
	const body = (await response.json()) as { time?: Record<string, string> };
	const version = pickVersion(body.time ?? {}, Date.now(), MAX_MAJOR[pkg]?.major);
	if (!version) throw new Error(`no stable version of ${pkg} is older than the release-age gate`);
	return version;
}

/** `bun install` needs the registry anyway, so there is no offline mode: versions are always resolved live. */
async function resolveVersions(): Promise<Record<VersionKey, string>> {
	const keys = Object.keys(VERSION_PLACEHOLDERS) as VersionKey[];
	try {
		const versions = await Promise.all(keys.map(resolveVersion));
		return Object.fromEntries(keys.map((key, index) => [key, versions[index]])) as Record<VersionKey, string>;
	} catch (error) {
		fail(`Could not resolve current package versions: ${error instanceof Error ? error.message : String(error)}`);
	}
}

// ── Ports ───────────────────────────────────────────────────────────────────────

/** A stable per-project offset in [0, 60), derived from the project name. */
export function portOffset(name: string): number {
	let hash = 0;
	for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
	return hash % 60;
}

export function portReplacements(name: string): Record<string, string> {
	const offset = portOffset(name);
	return Object.fromEntries(Object.entries(PORT_BASES).map(([key, base]) => [key, String(base + offset)]));
}

// ── Layers ──────────────────────────────────────────────────────────────────────

/** Layer folders are the ones with a `layer.json`; the glob only yields files that exist. */
async function availableLayers(): Promise<string[]> {
	const layers: string[] = [];
	for await (const path of new Bun.Glob("*/layer.json").scan({ cwd: LAYERS })) {
		layers.push(path.slice(0, path.indexOf("/")));
	}
	return layers.sort();
}

async function readManifest(layer: string): Promise<LayerManifest> {
	const path = `${LAYERS}/${layer}/layer.json`;
	if (!(await exists(path))) fail(`Unknown layer "${layer}". Available: ${(await availableLayers()).join(", ")}`);
	return (await Bun.file(path).json()) as LayerManifest;
}

/** The path whose existence means a repo already has `layer`. */
async function presencePath(layer: string, manifest: LayerManifest): Promise<string> {
	if (manifest.presence) return manifest.presence;
	for (const top of ["apps", "packages"]) {
		const dir = `${LAYERS}/${layer}/${top}`;
		if (!(await isDirectory(dir))) continue;
		const entries: string[] = [];
		for await (const entry of new Bun.Glob("*").scan({ cwd: dir, onlyFiles: false })) entries.push(entry);
		const [inner] = entries.sort();
		if (inner) return `${top}/${inner}`;
	}
	fail(`Layer "${layer}" has no apps/ or packages/ folder; give it a "presence" path in layer.json`);
}

/**
 * Requested layers plus everything they require, dependencies first. A required layer
 * the repo already has is satisfied and skipped; an explicitly requested one that
 * already exists is a collision, reported later like any other.
 */
export function resolveLayerOrder(
	requested: string[],
	manifests: (layer: string) => Pick<LayerManifest, "requires">,
	present: (layer: string) => boolean
): string[] {
	const order: string[] = [];
	const visit = (layer: string, explicit: boolean, trail: string[]): void => {
		if (trail.includes(layer)) throw new Error(`Layer dependency cycle: ${[...trail, layer].join(" → ")}`);
		if (order.includes(layer)) return;
		if (!explicit && present(layer)) return;
		for (const dependency of manifests(layer).requires) visit(dependency, false, [...trail, layer]);
		order.push(layer);
	};
	for (const layer of requested) visit(layer, true, []);
	return order;
}

/**
 * Files a template folder contributes. Finder and IDE droppings are not part of a
 * template: copying `.DS_Store` into every scaffolded repo is noise at best and a
 * stale-folder reveal at worst.
 */
export function isTemplateFile(name: string): boolean {
	return name !== ".DS_Store";
}

/**
 * Every file under `dir`, with its path relative to `dir`. `dot: true` is not
 * optional: templates ship `.github/`, `.agents/` and `.gitignore`, and a plain glob
 * silently drops all of them.
 */
async function templateFiles(dir: string): Promise<PlannedFile[]> {
	const files: PlannedFile[] = [];
	for await (const path of new Bun.Glob("**/*").scan({ cwd: dir, onlyFiles: true, dot: true })) {
		if (!isTemplateFile(basename(path))) continue;
		files.push({ source: `${dir}/${path}`, path });
	}
	return files.sort((a, b) => a.path.localeCompare(b.path));
}

async function layerFiles(layer: string): Promise<PlannedFile[]> {
	return (await templateFiles(`${LAYERS}/${layer}`)).filter(
		(file) => !LAYER_META.has(file.path) && !file.path.startsWith(`${LAYER_META_DIR}/`)
	);
}

async function layerFragment(layer: string, file: string): Promise<string | null> {
	const path = `${LAYERS}/${layer}/${LAYER_META_DIR}/${file}`;
	return (await exists(path)) ? Bun.file(path).text() : null;
}

// ── Merges into files the foundation (or an earlier layer) owns ─────────────────

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Objects merge key by key, arrays union, anything else from `patch` wins. */
export function deepMerge(base: Json, patch: Json): Json {
	const output: Json = { ...base };
	for (const [key, value] of Object.entries(patch)) {
		const existing = output[key];
		if (isObject(existing) && isObject(value)) output[key] = deepMerge(existing, value);
		else if (Array.isArray(existing) && Array.isArray(value)) output[key] = [...new Set([...existing, ...value])];
		else output[key] = value;
	}
	return output;
}

function sortKeys(value: unknown): unknown {
	if (!isObject(value)) return value;
	return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)));
}

/** Dependency maps stay alphabetical; everything else keeps its order. */
export function mergePackageJson(text: string, patch: Json): string {
	const merged = deepMerge(JSON.parse(text) as Json, patch);
	for (const key of ["dependencies", "devDependencies", "overrides", "patchedDependencies"]) {
		if (key in merged) merged[key] = sortKeys(merged[key]);
	}
	const catalogs = isObject(merged.workspaces) ? merged.workspaces.catalogs : undefined;
	if (isObject(catalogs)) for (const name of Object.keys(catalogs)) catalogs[name] = sortKeys(catalogs[name]);
	return `${JSON.stringify(merged, null, "\t")}\n`;
}

/** Inserts `text` on its own line(s) directly before the line holding `marker`, matching its indentation. */
export function insertBeforeMarker(source: string, marker: string, text: string): string | null {
	const lines = source.split("\n");
	const index = lines.findIndex((line) => line.includes(marker));
	if (index === -1) return null;
	const indent = lines[index]?.match(/^\s*/)?.[0] ?? "";
	const block = text
		.replace(/\n$/, "")
		.split("\n")
		.map((line) => (line === "" ? "" : `${indent}${line}`));
	return [...lines.slice(0, index), ...block, ...lines.slice(index)].join("\n");
}

const STACK_MARKER = "<!-- Add a line per layer";
const PATTERNS_MARKER = "<!-- Below this line, record each subsystem";
/** The column the directory tree's `#` comments start at in the AGENTS.md template. */
const TREE_COMMENT_COLUMN = 24;

/** Inserts an entry among the indented children of `apps/` or `packages/`, keeping them sorted. */
export function insertTreeEntry(text: string, entry: TreeEntry): string {
	const [parent, child] = entry.path.split("/");
	if (!parent || !child) return text;
	const lines = text.split("\n");
	const start = lines.findIndex((line) => line.startsWith(`${parent}/`));
	if (start === -1) return text;
	let end = start + 1;
	while (end < lines.length && /^ {2}\S/.test(lines[end] ?? "")) end++;
	const line = `  ${child}/`.padEnd(TREE_COMMENT_COLUMN) + `# ${entry.comment}`;
	const children = [...lines.slice(start + 1, end), line].sort((a, b) => a.trim().localeCompare(b.trim()));
	return [...lines.slice(0, start + 1), ...children, ...lines.slice(end)].join("\n");
}

/** Appends a bullet to the end of the Stack list (the list sits directly above the marker comment). */
export function insertStackLine(text: string, bullet: string): string {
	const marker = text.indexOf(STACK_MARKER);
	if (marker === -1) return text;
	return `${text.slice(0, marker).trimEnd()}\n${bullet}\n\n${text.slice(marker)}`;
}

/** Appends bullets to the end of the Key Patterns list. */
export function insertPatterns(text: string, bullets: string): string {
	const marker = text.indexOf(PATTERNS_MARKER);
	if (marker === -1) return text;
	return `${text.slice(0, marker).trimEnd()}\n${bullets.trimEnd()}\n\n${text.slice(marker)}`;
}

function mergeAgents(text: string, manifest: LayerManifest): string {
	let output = text;
	for (const entry of manifest.agentsTree ?? []) output = insertTreeEntry(output, entry);
	if (manifest.agentsStack) output = insertStackLine(output, manifest.agentsStack);
	if (manifest.agentsPatterns) output = insertPatterns(output, manifest.agentsPatterns);
	return output;
}

const CI_JOBS_MARKER = "# scaffold:ci-jobs";

/**
 * A layer's CI job (`_scaffold/ci-job.yml`, already indented under `jobs:`) lands
 * before the aggregate gate, and its name joins the gate's `needs` — a job left out of
 * `needs` runs but gates nothing.
 */
export function addCiJob(ci: string, job: string): string {
	const name = job.match(/^ {2}([a-z][a-z0-9-]*):\s*$/m)?.[1];
	const withJob = insertBeforeMarker(ci, CI_JOBS_MARKER, `${job.trimEnd().replace(/^ {2}/gm, "")}\n`);
	if (!name || withJob === null) return ci;
	return withJob.replace(/^(\s*needs:\s*\[)([^\]]*)\]/m, (_line, open: string, list: string) => `${open}${list}, ${name}]`);
}

const COMPOSE_SERVICES_MARKER = "# scaffold:services";
const COMPOSE_VOLUMES_MARKER = "# scaffold:volumes";

/** The indented body under one top-level key of a compose fragment. */
function composeSection(fragment: string, key: string): string {
	const match = fragment.match(new RegExp(`^${key}:\\s*\\n((?:(?:[ \\t]+.*)?\\n)*)`, "m"));
	return (match?.[1] ?? "").replace(/\n+$/, "");
}

const dedent2 = (block: string) => block.replace(/^ {2}/gm, "");

/**
 * Local infrastructure accumulates in one docker-compose.yml. A layer contributes a
 * `_scaffold/compose.yml` with `services:` (and optionally `volumes:`); this merges it
 * as text so its comments survive. The file is created on first use only — compose
 * rejects an empty `services:` mapping.
 */
export function mergeCompose(existing: string | null, fragment: string, projectName: string): string {
	const services = composeSection(fragment, "services");
	const volumes = composeSection(fragment, "volumes");
	let output =
		existing ??
		[
			`name: ${projectName}`,
			"",
			"# Local infrastructure only — never a deployment artifact. Host ports are derived from the",
			"# project name at scaffold time so two projects' stacks can run side by side; each one can be",
			"# overridden with the env var named in its mapping (match the URL in .env.local).",
			"services:",
			`  ${COMPOSE_SERVICES_MARKER}`,
			"",
		].join("\n");
	if (services) output = insertBeforeMarker(output, COMPOSE_SERVICES_MARKER, `${dedent2(services)}\n`) ?? output;
	if (volumes) {
		if (!output.includes(COMPOSE_VOLUMES_MARKER)) output = `${output.trimEnd()}\n\nvolumes:\n  ${COMPOSE_VOLUMES_MARKER}\n`;
		output = insertBeforeMarker(output, COMPOSE_VOLUMES_MARKER, dedent2(volumes)) ?? output;
	}
	return output;
}

// ── Plan + write ────────────────────────────────────────────────────────────────

type Plan = {
	dir: string;
	files: PlannedFile[];
	symlinks: { path: string; target: string }[];
	layers: string[];
	replacements: Record<string, string>;
};

/** `.claude/` holds only relative symlinks into `.agents/` — the single source for every agent. */
const FOUNDATION_SYMLINKS = [
	{ path: ".claude/rules/git-commits-and-prs.md", target: "../../.agents/rules/git-commits-and-prs.md" },
];

/** Every `.agents/skills/<name>` or `.agents/rules/<file>` a layer ships gets its `.claude/` symlink. */
function agentSymlinks(files: PlannedFile[]): { path: string; target: string }[] {
	const links = new Map<string, string>();
	for (const { path } of files) {
		const skill = path.match(/^\.agents\/skills\/([^/]+)\//)?.[1];
		if (skill) links.set(`.claude/skills/${skill}`, `../../.agents/skills/${skill}`);
		const rule = path.match(/^\.agents\/rules\/([^/]+)$/)?.[1];
		if (rule) links.set(`.claude/rules/${rule}`, `../../.agents/rules/${rule}`);
	}
	return [...links].map(([path, target]) => ({ path, target }));
}

async function readState(dir: string): Promise<string[]> {
	const path = `${dir}/${STATE_FILE}`;
	if (!(await exists(path))) return [];
	return ((await Bun.file(path).json()) as { layers?: string[] }).layers ?? [];
}

async function writeState(dir: string, layers: string[]): Promise<void> {
	const state = {
		$comment: "Written by the scaffold-project skill. Lists the layers this repo was built from; `--add` reads it.",
		layers: [...new Set([...(await readState(dir)), ...layers])],
	};
	await Bun.write(`${dir}/${STATE_FILE}`, `${JSON.stringify(state, null, "\t")}\n`);
}

async function readRootPackage(dir: string): Promise<{
	name?: string;
	packageManager?: string;
	catalog?: Record<string, string>;
}> {
	const path = `${dir}/package.json`;
	if (!(await exists(path))) fail(`${dir} has no package.json — scaffold the foundation first (--name).`);
	const pkg = (await Bun.file(path).json()) as {
		name?: string;
		packageManager?: string;
		workspaces?: { catalogs?: Record<string, Record<string, string>> };
	};
	const catalogs = pkg.workspaces?.catalogs ?? {};
	return { name: pkg.name, packageManager: pkg.packageManager, catalog: Object.assign({}, ...Object.values(catalogs)) };
}

/** In add mode the repo already pins everything a layer template needs. */
async function replacementsFromRepo(dir: string, name: string | undefined): Promise<Record<string, string>> {
	const root = await readRootPackage(dir);
	const scope = root.name?.match(/^@([^/]+)\/source$/)?.[1] ?? fail(`root package.json name must be "@<scope>/source"`);
	const bun = root.packageManager?.match(/^bun@(.+)$/)?.[1] ?? fail(`root package.json has no "packageManager": "bun@x.y.z"`);
	const projectName = name ?? basename(dir);
	const replacements: Record<string, string> = {
		__SCOPE__: scope,
		__NAME__: projectName,
		__BUN_VERSION__: bun,
		...portReplacements(projectName),
	};
	for (const key of Object.keys(VERSION_PLACEHOLDERS) as VersionKey[]) {
		const pinned = root.catalog?.[key];
		if (pinned) replacements[VERSION_PLACEHOLDERS[key]] = pinned.replace(/^[\^~]/, "");
	}
	return replacements;
}

async function buildPlan(options: Options): Promise<Plan> {
	const { mode, dir } = options;
	if (mode.kind === "list") fail("unreachable");
	const isNew = mode.kind === "new";

	// Manifests and presence are read once, up front, so `resolveLayerOrder` stays a
	// synchronous pure function (it has its own tests).
	const installed = isNew ? [] : await readState(dir);
	const names = await availableLayers();
	const manifests = new Map<string, LayerManifest>();
	const presentNow = new Set<string>();
	for (const name of names) {
		const manifest = await readManifest(name);
		manifests.set(name, manifest);
		if (!isNew && (installed.includes(name) || (await exists(`${dir}/${await presencePath(name, manifest)}`)))) {
			presentNow.add(name);
		}
	}
	const manifestOf = (layer: string): Pick<LayerManifest, "requires"> =>
		manifests.get(layer) ?? fail(`Unknown layer "${layer}". Available: ${names.join(", ")}`);

	let layers: string[];
	try {
		layers = resolveLayerOrder(mode.layers, manifestOf, (layer) => presentNow.has(layer));
	} catch (error) {
		fail(error instanceof Error ? error.message : String(error));
	}
	if (!isNew && layers.length === 0) fail("Nothing to add — every requested layer is already present.");

	const layerPlans = await Promise.all(layers.map(layerFiles));
	const files = [...(isNew ? await templateFiles(FOUNDATION) : []), ...layerPlans.flat()];
	const symlinks = [...(isNew ? FOUNDATION_SYMLINKS : []), ...agentSymlinks(layerPlans.flat())];

	let replacements: Record<string, string>;
	if (isNew) {
		const versions = await resolveVersions();
		replacements = {
			__SCOPE__: mode.scope,
			__NAME__: mode.name,
			__DESCRIPTION__: mode.description,
			__BUN_VERSION__: Bun.version,
			...portReplacements(mode.name),
		};
		for (const key of Object.keys(VERSION_PLACEHOLDERS) as VersionKey[]) {
			replacements[VERSION_PLACEHOLDERS[key]] = versions[key];
		}
	} else {
		replacements = await replacementsFromRepo(dir, mode.name);
	}
	return { dir, files, symlinks, layers, replacements };
}

function render(source: string, replacements: Record<string, string>): string {
	let output = source;
	for (const [placeholder, value] of Object.entries(replacements)) output = output.replaceAll(placeholder, value);
	return output;
}

/** A manifest's `next` steps are templates too: render this project's ports into them. */
export function renderSteps(steps: readonly string[], replacements: Record<string, string>): string[] {
	return steps.map((step) => render(step, replacements));
}

async function edit(dir: string, path: string, transform: (text: string | null) => string | null): Promise<void> {
	const full = `${dir}/${path}`;
	const before = (await exists(full)) ? await Bun.file(full).text() : null;
	const after = transform(before);
	if (after === null || after === before) return;
	// Bun.write creates the parent directories on the way.
	await Bun.write(full, after);
}

/** Files a layer may write or edit outside its own folder; checked for leftover placeholders afterwards. */
const MERGED_FILES = ["package.json", "AGENTS.md", ".env.example", "docker-compose.yml", ".github/workflows/ci.yml"];

async function applyLayer(plan: Plan, layer: string): Promise<string[]> {
	const { dir, replacements } = plan;
	const manifest = JSON.parse(render(JSON.stringify(await readManifest(layer)), replacements)) as LayerManifest;
	const touched: string[] = [];

	if (manifest.rootPackage) {
		await edit(dir, "package.json", (text) => text && mergePackageJson(text, manifest.rootPackage ?? {}));
	}
	for (const [file, patch] of Object.entries(manifest.packageJson ?? {})) {
		await edit(dir, file, (text) => text && mergePackageJson(text, patch));
		touched.push(file);
	}
	if (manifest.envExample) await edit(dir, ".env.example", (text) => `${(text ?? "").trimEnd()}\n${manifest.envExample}`);
	for (const [file, text] of Object.entries(manifest.append ?? {})) {
		await edit(dir, file, (existing) => `${existing ? `${existing.trimEnd()}\n\n` : ""}${text.trimEnd()}\n`);
		touched.push(file);
	}
	for (const insert of manifest.inserts ?? []) {
		await edit(dir, insert.file, (text) => {
			if (text === null) return null;
			const next = insertBeforeMarker(text, insert.marker, insert.text);
			if (next === null) fail(`Layer "${layer}": marker "${insert.marker}" not found in ${insert.file}`);
			return next;
		});
		touched.push(insert.file);
	}
	await edit(dir, "AGENTS.md", (text) => text && mergeAgents(text, manifest));

	const compose = await layerFragment(layer, "compose.yml");
	if (compose) {
		await edit(dir, "docker-compose.yml", (text) =>
			mergeCompose(text, render(compose, replacements), replacements.__NAME__ ?? "app")
		);
	}
	const ciJob = await layerFragment(layer, "ci-job.yml");
	if (ciJob) await edit(dir, ".github/workflows/ci.yml", (text) => text && addCiJob(text, render(ciJob, replacements)));
	return touched;
}

async function applyPlan(plan: Plan): Promise<void> {
	const { dir, replacements } = plan;
	// Bun.write creates parent directories, so the writes run concurrently.
	await Promise.all(
		plan.files.map(async (file) => {
			await Bun.write(`${dir}/${file.path}`, render(await Bun.file(file.source).text(), replacements));
		})
	);
	for (const link of plan.symlinks) symlink(link.target, `${dir}/${link.path}`);

	const touched: string[] = [];
	// Sequential on purpose: every layer edits the same root files.
	for (const layer of plan.layers) touched.push(...(await applyLayer(plan, layer)));
	await writeState(dir, plan.layers);

	const written = [...new Set([...plan.files.map((file) => file.path), ...MERGED_FILES, ...touched])];
	const leftovers: string[] = [];
	for (const path of written) {
		const full = `${dir}/${path}`;
		if ((await exists(full)) && PLACEHOLDER.test(await Bun.file(full).text())) leftovers.push(path);
	}
	if (leftovers.length > 0) fail(`Unreplaced placeholders remain in: ${leftovers.join(", ")}`);
}

async function printNext(plan: Plan, mode: Mode): Promise<void> {
	const where = fromCwd(plan.dir);
	const steps =
		mode.kind === "new"
			? [
					`cd ${where}`,
					"git init -b main               # before install, so the hooks get installed",
					"bun install",
					"bunx biome check --write .     # absorb formatting differences in the resolved Biome version",
					"bun run verify                 # must be green before writing any feature code",
				]
			: ["bun install", "bunx biome check --write .", "bun run verify"];
	const layerSteps: string[] = [];
	for (const layer of plan.layers) {
		for (const step of renderSteps((await readManifest(layer)).next ?? [], plan.replacements)) {
			layerSteps.push(`[${layer}] ${step}`);
		}
	}
	console.log(`\nNext:\n${[...steps, ...layerSteps].map((step) => `  ${step}`).join("\n")}\n`);
}

async function main(): Promise<void> {
	const options = parseArgs(process.argv.slice(2));
	const { mode } = options;

	if (mode.kind === "list") {
		for (const layer of await availableLayers()) {
			const manifest = await readManifest(layer);
			const requires = manifest.requires.length > 0 ? ` (requires: ${manifest.requires.join(", ")})` : "";
			console.log(`  ${layer.padEnd(14)} ${manifest.description}${requires}`);
		}
		return;
	}

	if ((await exists(options.dir)) && !(await isDirectory(options.dir))) {
		fail(`${options.dir} exists and is not a directory`);
	}
	const plan = await buildPlan(options);

	const targets = [...plan.files.map((file) => file.path), ...plan.symlinks.map((link) => link.path)];
	const collisions: string[] = [];
	for (const path of targets) {
		if (await exists(`${plan.dir}/${path}`)) collisions.push(path);
	}
	if (collisions.length > 0) {
		fail(
			`Refusing to overwrite ${collisions.length} existing file(s) in ${plan.dir}:\n` +
				collisions.map((path) => `    ${path}`).join("\n") +
				"\n  Scaffold into an empty directory, or move these out of the way first."
		);
	}

	if (options.dryRun) {
		console.log(`Would write into ${plan.dir}${plan.layers.length ? ` (layers: ${plan.layers.join(", ")})` : ""}:`);
		for (const path of targets.sort()) console.log(`  ${path}`);
		return;
	}

	await applyPlan(plan);
	const count = targets.length;
	const layerNote = plan.layers.length ? `; layers: ${plan.layers.join(", ")}` : "";
	if (mode.kind === "new") console.log(`✔ Scaffolded @${mode.scope} (${count} files${layerNote}) into ${plan.dir}`);
	else console.log(`✔ Added ${plan.layers.join(", ")} (${count} files) to ${plan.dir}`);
	await printNext(plan, mode);
}

if (import.meta.main) await main();

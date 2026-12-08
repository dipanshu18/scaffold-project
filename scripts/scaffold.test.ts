import { describe, expect, test } from "bun:test";
import {
	absolutePath,
	addCiJob,
	deepMerge,
	insertBeforeMarker,
	insertPatterns,
	insertStackLine,
	insertTreeEntry,
	isTemplateFile,
	mergeCompose,
	mergePackageJson,
	pickVersion,
	portOffset,
	portReplacements,
	renderSteps,
	resolveLayerOrder,
} from "./scaffold";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse("2026-06-01T00:00:00.000Z");
const ago = (days: number) => new Date(NOW - days * DAY).toISOString();

describe("pickVersion", () => {
	const time = { created: ago(900), "1.9.0": ago(400), "2.0.0": ago(30), "2.1.0-beta.1": ago(10), "2.1.0": ago(1) };

	test("takes the newest stable version old enough for the install gate", () => {
		expect(pickVersion(time, NOW)).toBe("2.0.0");
	});

	test("respects a major cap", () => {
		expect(pickVersion(time, NOW, 1)).toBe("1.9.0");
	});

	test("is null when nothing qualifies", () => {
		expect(pickVersion({ "1.0.0": ago(1) }, NOW)).toBeNull();
	});
});

describe("absolutePath", () => {
	test("resolves a relative path against the invocation directory", () => {
		expect(absolutePath("acme")).toBe(`${process.cwd()}/acme`);
		expect(absolutePath("./acme/")).toBe(`${process.cwd()}/acme`);
	});

	test("collapses `.` and `..`, and leaves an absolute path alone", () => {
		expect(absolutePath("/tmp/./acme/../other")).toBe("/tmp/other");
		expect(absolutePath("/tmp/acme")).toBe("/tmp/acme");
		expect(absolutePath("../acme")).toBe(`${process.cwd().replace(/\/[^/]+$/, "")}/acme`);
	});
});

describe("resolveLayerOrder", () => {
	const requires: Record<string, string[]> = { api: ["logger"], "api-client": ["api"], logger: [], db: [] };
	const manifests = (layer: string) => ({ requires: requires[layer] ?? [] });

	test("puts dependencies first, once", () => {
		expect(resolveLayerOrder(["api-client", "db", "api"], manifests, () => false)).toEqual([
			"logger",
			"api",
			"api-client",
			"db",
		]);
	});

	test("skips a dependency the repo already has, but not an explicit request", () => {
		const present = (layer: string) => layer === "logger" || layer === "api";
		expect(resolveLayerOrder(["api-client"], manifests, present)).toEqual(["api-client"]);
		expect(resolveLayerOrder(["api"], manifests, present)).toEqual(["api"]);
	});

	test("refuses a cycle", () => {
		const cyclic = (layer: string) => ({ requires: layer === "a" ? ["b"] : ["a"] });
		expect(() => resolveLayerOrder(["a"], cyclic, () => false)).toThrow(/cycle/);
	});
});

describe("insertBeforeMarker", () => {
	const source = 'const x = [\n\t// scaffold:items\n\t"a",\n];';

	test("inserts above the marker at its indentation", () => {
		expect(insertBeforeMarker(source, "scaffold:items", '"z",')).toBe('const x = [\n\t"z",\n\t// scaffold:items\n\t"a",\n];');
	});

	test("is null when the marker is missing", () => {
		expect(insertBeforeMarker(source, "scaffold:nope", "x")).toBeNull();
	});
});

describe("package.json merges", () => {
	test("objects merge, arrays union, scalars from the patch win", () => {
		expect(deepMerge({ a: { b: 1 }, list: [1, 2], v: "old" }, { a: { c: 2 }, list: [2, 3], v: "new" })).toEqual({
			a: { b: 1, c: 2 },
			list: [1, 2, 3],
			v: "new",
		});
	});

	test("dependency maps and catalogs stay sorted", () => {
		const base = JSON.stringify({ devDependencies: { zod: "1" }, workspaces: { catalogs: { general: { zod: "1" } } } });
		const merged = JSON.parse(
			mergePackageJson(base, {
				devDependencies: { abc: "1" },
				workspaces: { catalogs: { react: { react: "19" }, general: { biome: "2" } } },
			})
		);
		expect(Object.keys(merged.devDependencies)).toEqual(["abc", "zod"]);
		expect(Object.keys(merged.workspaces.catalogs.general)).toEqual(["biome", "zod"]);
		expect(merged.workspaces.catalogs.react).toEqual({ react: "19" });
	});
});

describe("addCiJob", () => {
	const ci = ["jobs:", "  gate:", "    runs-on: x", "", "  # scaffold:ci-jobs", "", "  ci:", "    needs: [gate, tasks]", ""].join(
		"\n"
	);
	const job = ["  # Migrations.", "  migrations:", "    runs-on: ubuntu-latest", "    steps:", "      - run: echo migrate", ""].join(
		"\n"
	);

	test("lands the job before the marker and adds it to the aggregate gate", () => {
		const merged = addCiJob(ci, job);
		expect(merged).toContain(
			"  # Migrations.\n  migrations:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo migrate\n  # scaffold:ci-jobs"
		);
		expect(merged).toContain("needs: [gate, tasks, migrations]");
	});

	test("a second job keeps the first", () => {
		const second = job.replace("migrations:", "integration:");
		expect(addCiJob(addCiJob(ci, job), second)).toContain("needs: [gate, tasks, migrations, integration]");
	});
});

describe("mergeCompose", () => {
	const postgres = "services:\n  postgres:\n    image: postgres:17-alpine\n\nvolumes:\n  pg-data:\n";
	const redis = "services:\n  # Cache and queues.\n  redis:\n    image: redis:7-alpine\n";

	test("creates the file on first use, with volumes only when a layer has some", () => {
		const created = mergeCompose(null, redis, "acme");
		expect(created).toStartWith("name: acme\n");
		expect(created).toContain("services:\n  # Cache and queues.\n  redis:\n    image: redis:7-alpine\n  # scaffold:services");
		expect(created).not.toContain("volumes:");
	});

	test("later fragments add services and open the volumes section once", () => {
		const merged = mergeCompose(mergeCompose(null, redis, "acme"), postgres, "acme");
		expect(merged).toContain("  redis:\n    image: redis:7-alpine\n  postgres:\n    image: postgres:17-alpine\n  # scaffold:services");
		expect(merged).toContain("volumes:\n  pg-data:\n  # scaffold:volumes");
		expect(Bun.YAML.parse(merged)).toMatchObject({ services: { redis: {}, postgres: {} }, volumes: { "pg-data": null } });
	});
});

describe("AGENTS.md merges", () => {
	const agents = [
		"## Stack",
		"",
		"- **Runtime**: Bun",
		"",
		"<!-- Add a line per layer as it is scaffolded -->",
		"",
		"## Key Patterns",
		"",
		"- **Result.** Things return results.",
		"",
		"<!-- Below this line, record each subsystem's decisions -->",
		"",
		"```",
		"apps/                   # deployable things",
		"packages/",
		"  biome-config/         # lint rules",
		"  types/                # Result",
		"scripts/                # repo scripts",
		"```",
	].join("\n");

	test("a tree entry lands sorted among its siblings, comment aligned", () => {
		const merged = insertTreeEntry(agents, { path: "packages/db", comment: "Drizzle + PostgreSQL" });
		expect(merged).toContain(
			"  biome-config/         # lint rules\n  db/                   # Drizzle + PostgreSQL\n  types/                # Result"
		);
	});

	test("a stack bullet joins the list without a blank line", () => {
		expect(insertStackLine(agents, "- **Database**: PostgreSQL")).toContain(
			"- **Runtime**: Bun\n- **Database**: PostgreSQL\n\n<!-- Add a line per layer"
		);
	});

	test("pattern bullets join the Key Patterns list", () => {
		expect(insertPatterns(agents, "- **Queues.** Ids, not records.\n")).toContain(
			"- **Result.** Things return results.\n- **Queues.** Ids, not records.\n\n<!-- Below this line"
		);
	});
});

describe("template files", () => {
	test("IDE and Finder droppings never reach a scaffolded repo", () => {
		expect(isTemplateFile(".DS_Store")).toBe(false);
		expect(isTemplateFile("package.json")).toBe(true);
		expect(isTemplateFile("AGENTS.md")).toBe(true);
	});
});

describe("renderSteps", () => {
	test("renders the project's placeholders into a manifest's next steps", () => {
		expect(renderSteps(["health on __WORKER_PORT__", "no placeholders"], { __WORKER_PORT__: "3207" })).toEqual([
			"health on 3207",
			"no placeholders",
		]);
	});
});

describe("ports", () => {
	test("one stable offset per project, applied to every base", () => {
		expect(portOffset("acme")).toBe(portOffset("acme"));
		const ports = portReplacements("acme");
		const offset = portOffset("acme");
		expect(ports.__PG_PORT__).toBe(String(54330 + offset));
		expect(ports.__WEB_PORT__).toBe(String(4100 + offset));
		for (const name of ["acme", "orbit", "a", "a-much-longer-project-name"]) {
			expect(portOffset(name)).toBeGreaterThanOrEqual(0);
			expect(portOffset(name)).toBeLessThan(60);
		}
	});
});

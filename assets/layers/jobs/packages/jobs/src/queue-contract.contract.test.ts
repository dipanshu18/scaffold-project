/**
 * Queues and workers are never constructed at module scope.
 *
 * `new Queue()` dials Redis immediately and BullMQ retries forever, so a queue built
 * while a module is being imported keeps any process that merely imports the producer
 * alive — a frontend build with no Redis never exits, and a test run hangs. The ONE
 * sanctioned construction is inside `defineQueue`'s lazy getter. Workers belong to
 * `apps/worker`: this package is imported by producers, and starting a worker here
 * would make an API process consume its own jobs.
 *
 * Nothing in the type system can see either rule, and the risk is an import that does
 * not exist yet, so this scans the source. Test files are excluded: an integration
 * test legitimately builds a Worker against real Redis, and this file names the
 * constructors it forbids.
 */
import { describe, expect, test } from "bun:test";

const ALLOWED_QUEUE_FILE = "queues.ts";
const QUEUE_FACTORY = "export function defineQueue";
const QUEUE_CONSTRUCTION = /\bnew Queue\b/g;
const WORKER_CONSTRUCTION = /\bnew Worker\b/g;

/** Prose in comments must not count as a construction (`queues.ts` explains the rule). */
function stripComments(source: string): string {
	return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

async function sourceFiles(): Promise<string[]> {
	const files: string[] = [];
	for await (const path of new Bun.Glob("**/*.ts").scan({ cwd: import.meta.dir, onlyFiles: true })) {
		if (!path.endsWith(".test.ts")) files.push(path);
	}
	return files;
}

function occurrences(source: string, pattern: RegExp): number[] {
	return [...source.matchAll(pattern)].map((match) => match.index ?? 0);
}

/** Why `source` breaks the queue rule, if it does. Extracted to keep the test itself simple. */
function offendersIn(path: string, source: string): string[] {
	const constructions = occurrences(source, QUEUE_CONSTRUCTION);
	if (constructions.length === 0) return [];
	if (path !== ALLOWED_QUEUE_FILE) return [`${path} constructs a Queue`];

	const start = source.indexOf(QUEUE_FACTORY);
	const nextExport = start === -1 ? -1 : source.indexOf("\nexport ", start + 1);
	const outside = constructions.some(
		(index) => start === -1 || index < start || (nextExport !== -1 && index > nextExport)
	);
	return outside ? [`${path} constructs a Queue outside defineQueue`] : [];
}

describe("queue construction contract", () => {
	test("finds the sources it is meant to guard", async () => {
		expect(await sourceFiles()).toContain(ALLOWED_QUEUE_FILE);
	});

	test("every `new Queue` sits inside defineQueue", async () => {
		const offenders: string[] = [];
		for (const path of await sourceFiles()) {
			const source = stripComments(await Bun.file(`${import.meta.dir}/${path}`).text());
			offenders.push(...offendersIn(path, source));
		}
		expect(offenders, "construct queues lazily in defineQueue(); never at module scope").toEqual([]);
	});

	test("a package a producer imports never constructs a Worker", async () => {
		const offenders: string[] = [];
		for (const path of await sourceFiles()) {
			const source = stripComments(await Bun.file(`${import.meta.dir}/${path}`).text());
			if (occurrences(source, WORKER_CONSTRUCTION).length > 0) offenders.push(path);
		}
		expect(offenders, "workers live in apps/worker; they process jobs, they do not enqueue them").toEqual([]);
	});
});

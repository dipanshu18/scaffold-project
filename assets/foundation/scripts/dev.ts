#!/usr/bin/env bun
/**
 * Local dev bootstrap — `bun run dev`.
 *
 *   1. Starts the local infrastructure in docker-compose.yml, if the repo has one, and
 *      waits for it to be healthy.
 *   2. Applies database migrations, if the repo has packages/db.
 *   3. Runs `turbo dev`, forwarding extra arguments (e.g. `bun run dev --filter=@x/api`).
 *
 * Bun loads the root `.env.local` into this process automatically, and every child
 * inherits it; turbo then passes each app only the variables in its `passThroughEnv`.
 * Containers are left running on exit (fast restarts); stop them with
 * `docker compose down`.
 *
 *   --skip-services     do not touch docker (point .env.local at remote services instead)
 *   --skip-migrations   do not migrate
 */
/** Bun has no path module: a file URL resolves `..` and normalizes the separators. */
const root = Bun.fileURLToPath(new URL("..", import.meta.url)).replace(/\/+$/, "");
const args = process.argv.slice(2);
const skipServices = args.includes("--skip-services");
const skipMigrations = args.includes("--skip-migrations");
const turboArgs = args.filter((arg) => arg !== "--skip-services" && arg !== "--skip-migrations");

async function run(label: string, cmd: string[]): Promise<void> {
	console.log(`[dev] ${label}`);
	const code = await Bun.spawn(cmd, { cwd: root, stdin: "inherit", stdout: "inherit", stderr: "inherit" }).exited;
	if (code !== 0) {
		console.error(`[dev] "${label}" failed (exit ${code})`);
		process.exit(code);
	}
}

async function dockerAvailable(): Promise<boolean> {
	try {
		return (await Bun.spawn(["docker", "info"], { stdout: "ignore", stderr: "ignore" }).exited) === 0;
	} catch {
		return false;
	}
}

async function rootPackageName(): Promise<string> {
	const pkg = (await Bun.file(`${root}/package.json`).json()) as { name: string };
	return pkg.name;
}

if (!skipServices && (await Bun.file(`${root}/docker-compose.yml`).exists())) {
	if (!(await dockerAvailable())) {
		console.error(
			"[dev] Docker is not running. Start it, or pass --skip-services and point .env.local at running services."
		);
		process.exit(1);
	}
	await run("starting local services", ["docker", "compose", "up", "-d", "--wait"]);
}

if (!skipMigrations && (await Bun.file(`${root}/packages/db/package.json`).exists())) {
	const scope = (await rootPackageName()).split("/")[0];
	await run("applying migrations", ["bun", "run", "--filter", `${scope}/db`, "migrate"]);
}

await run("turbo dev", ["bunx", "turbo", "dev", ...turboArgs]);

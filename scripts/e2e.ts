#!/usr/bin/env bun
/**
 * Proves layers green the way a user would meet them: scaffold a throwaway project,
 * install, format, and run the full `verify`. Optionally brings up the project's local
 * services and runs every `integration` script, then tears the services down.
 *
 *   bun scripts/e2e.ts --layers api-client,db [--name e2e-db] [--dir <parent>] [--services] [--keep]
 *
 * Exit code 0 means every step passed. The log of each step is written next to the
 * project as `<name>.<step>.log` so a failure can be read without re-running.
 *
 * Use a distinct --name per concurrent run: the name picks the project's local ports.
 */
function flag(name: string): string | undefined {
	const index = process.argv.indexOf(name);
	return index === -1 ? undefined : process.argv[index + 1];
}

/** Bun has no path module: a file URL resolves `..` and normalizes the separators. */
function absolute(path: string): string {
	return Bun.fileURLToPath(new URL(path, Bun.pathToFileURL(`${process.cwd()}/`)));
}

const layers = flag("--layers") ?? "";
const name = flag("--name") ?? `e2e-${layers.replaceAll(",", "-") || "foundation"}`.slice(0, 40);
const parent = absolute(flag("--dir") ?? `${Bun.env.TMPDIR ?? "/tmp"}/scaffold-e2e`);
const withServices = process.argv.includes("--services");
const keep = process.argv.includes("--keep");
const dir = `${parent}/${name}`;
const scaffold = `${import.meta.dir}/scaffold.ts`;

async function shell(cmd: string[]): Promise<number> {
	return Bun.spawn(cmd, { stdout: "ignore", stderr: "ignore" }).exited;
}

await shell(["mkdir", "-p", parent]);
if (await Bun.file(dir).exists()) {
	if (await Bun.file(`${dir}/docker-compose.yml`).exists()) {
		await Bun.spawn(["docker", "compose", "down", "-v"], { cwd: dir, stdout: "ignore", stderr: "ignore" }).exited;
	}
	await shell(["rm", "-rf", dir]);
}

const env = { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0", CI: "1" };

async function step(label: string, cmd: string[], cwd: string, extraEnv: Record<string, string> = {}): Promise<boolean> {
	const started = performance.now();
	const proc = Bun.spawn(cmd, { cwd, env: { ...env, ...extraEnv }, stdout: "pipe", stderr: "pipe" });
	const [out, err, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
	const log = `${parent}/${name}.${label.replace(/[^a-z0-9]+/gi, "-")}.log`;
	await Bun.write(log, `$ ${cmd.join(" ")}\n\n${out}\n${err}`);
	const seconds = ((performance.now() - started) / 1000).toFixed(1);
	console.log(`${code === 0 ? "✔" : "✖"} ${label} (${seconds}s)${code === 0 ? "" : ` — see ${log}`}`);
	return code === 0;
}

async function readEnvFile(path: string): Promise<Record<string, string>> {
	if (!(await Bun.file(path).exists())) return {};
	const entries: Record<string, string> = {};
	for (const line of (await Bun.file(path).text()).split("\n")) {
		const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
		if (match?.[1] && match[2] !== undefined) entries[match[1]] = match[2];
	}
	return entries;
}

let ok = true;
const scaffoldArgs = ["bun", scaffold, "--name", name, "--dir", dir, ...(layers ? ["--with", layers] : [])];
ok &&= await step("scaffold", scaffoldArgs, parent);
ok &&= await step("git init", ["git", "init", "-q", "-b", "main"], dir);
ok &&= await step("install", ["bun", "install"], dir);
ok &&= await step("format", ["bunx", "biome", "check", "--write", "--colors=off", "."], dir);
// Layers ship schema, never migrations: the first migration is generated, as a user would.
if (ok && (await Bun.file(`${dir}/packages/db/package.json`).exists())) {
	ok &&= await step("db generate", ["bun", "run", "db:generate"], dir);
}
ok &&= await step("verify", ["bun", "run", "verify"], dir);
if (ok && (await Bun.file(`${dir}/apps/api/package.json`).exists())) {
	ok &&= await step("api binary", ["bun", "run", "--filter", "*/api", "build"], dir);
}

if (ok && withServices && (await Bun.file(`${dir}/docker-compose.yml`).exists())) {
	await Bun.write(`${dir}/.env.local`, Bun.file(`${dir}/.env.example`));
	const localEnv = await readEnvFile(`${dir}/.env.local`);
	ok &&= await step("services up", ["docker", "compose", "up", "-d", "--wait"], dir);
	if (ok && (await Bun.file(`${dir}/packages/db/package.json`).exists())) {
		ok &&= await step("migrate", ["bun", "run", "--filter", "*/db", "migrate"], dir, localEnv);
	}
	if (ok) ok &&= await step("integration", ["bun", "run", "test:integration"], dir, localEnv);
	if (!keep) await step("services down", ["docker", "compose", "down", "-v"], dir);
}

console.log(ok ? `\nGREEN — ${dir}` : `\nRED — ${dir}`);
if (ok && !keep) await shell(["rm", "-rf", dir]);
process.exit(ok ? 0 : 1);

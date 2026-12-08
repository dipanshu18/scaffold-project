/**
 * The Bun-only rule, as data and a pure parser — shared by the contract test in this
 * repo and by the scaffold skill's own test over the templates it ships.
 *
 * Bun is the runtime, the package manager, the test runner and the script runner. A
 * second tool is not a style preference: another package manager resolves its own
 * versions (and ignores the lockfile), and another runtime has different semantics for
 * the same code. `npx` is in the list for the same reason as `npm` — it downloads and
 * runs a package the lockfile never saw.
 *
 * The parser exists because the rule has to cover more than `package.json` scripts: a
 * workflow `run:` step, a prek hook `entry:` and a Dockerfile `RUN` are all places a
 * command can sneak in, and none of them is scanned by the package-script test.
 */

/** Commands that must never run in this repo. `npx` and `node` are not optional omissions. */
export const FOREIGN_TOOLS = ["npm", "npx", "pnpm", "pnpx", "yarn", "node"] as const;

/**
 * A foreign tool at a COMMAND position (start of the string, or after a shell
 * separator). Deliberately case-sensitive and not global: `NODE_ENV`, `node_modules`
 * and a path like `/usr/bin/node-version` must not match.
 */
export const FOREIGN_TOOL = new RegExp(`(?:^|[\\s;&|(])(${FOREIGN_TOOLS.join("|")})(?=\\s|$)`);

export type CommandLine = { readonly where: string; readonly command: string };

const INLINE = /^\s*(?:-\s*)?(?:run|entry):\s+(\S.*)$/;
const BLOCK = /^\s*(?:-\s*)?(?:run|entry):\s*[|>][+-]?\s*$/;
const DOCKER = /^\s*(RUN|CMD|ENTRYPOINT)\s+(\S.*)$/;

function indentOf(line: string): number {
	return line.match(/^\s*/)?.[0].length ?? 0;
}

/** `RUN`, `CMD` and `ENTRYPOINT` lines. A continuation is part of the same command. */
function dockerCommands(path: string, lines: string[]): CommandLine[] {
	const output: CommandLine[] = [];
	for (const [index, line] of lines.entries()) {
		const match = line.match(DOCKER);
		if (match?.[2]) output.push({ where: `${path}:${index + 1}`, command: match[2] });
	}
	return output;
}

/** The body of a `run: |` block, and the index of the first line after it. */
function blockBody(lines: string[], start: number): { body: string; next: number } {
	const parentIndent = indentOf(lines[start] ?? "");
	const body: string[] = [];
	let next = start + 1;
	while (next < lines.length) {
		const child = lines[next] ?? "";
		if (child.trim() !== "" && indentOf(child) <= parentIndent) break;
		body.push(child);
		next++;
	}
	return { body: body.join("\n"), next };
}

/** `run:` / `entry:` scalars, including `|` and `>` block scalars. */
function yamlCommands(path: string, lines: string[]): CommandLine[] {
	const output: CommandLine[] = [];
	for (let index = 0; index < lines.length; index++) {
		const line = lines[index] ?? "";
		if (BLOCK.test(line)) {
			const { body, next } = blockBody(lines, index);
			output.push({ where: `${path}:${index + 1}`, command: body });
			index = next - 1;
			continue;
		}
		const inline = line.match(INLINE);
		if (inline?.[1]) output.push({ where: `${path}:${index + 1}`, command: inline[1] });
	}
	return output;
}

/**
 * Every command-bearing value in a workflow, action, hook config or Dockerfile.
 *
 * `where` is `path:line` so a failure points at the exact place to fix.
 */
export function commandLines(path: string, text: string): CommandLine[] {
	const lines = text.split("\n");
	return /(^|\/)Dockerfile$/.test(path) ? dockerCommands(path, lines) : yamlCommands(path, lines);
}

/** The command lines that name a foreign tool. Empty means the file is Bun-only. */
export function foreignCommands(path: string, text: string): CommandLine[] {
	return commandLines(path, text).filter((line) => FOREIGN_TOOL.test(line.command));
}

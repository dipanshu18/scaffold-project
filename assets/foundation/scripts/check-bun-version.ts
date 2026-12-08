#!/usr/bin/env bun
/**
 * Fails when the local Bun is not the one root package.json pins in
 * `packageManager` — the version CI installs (.github/actions/setup).
 *
 * A runtime mismatch produces failures with nothing pointing at the runtime
 * (timeouts, lockfile churn, tests that pass locally and fail in CI). Policy:
 *   - exact match → ok
 *   - newer PATCH of the pinned minor → warn (bugfix-only, but not what CI runs)
 *   - older anything, or a different major/minor → fail
 *
 * Runs as a prek pre-push hook. Not run in CI: setup-bun already installs the
 * pin, and `lint-gates.contract.test.ts` holds that pin equal to packageManager.
 */

export type BunVersionCheck = { kind: "ok" } | { kind: "warn"; message: string } | { kind: "fail"; message: string };

type Version = { major: number; minor: number; patch: number };

const RELEASE = /^(\d+)\.(\d+)\.(\d+)/;

export function pinnedBunVersion(pkg: { packageManager?: string }): string | null {
	const match = pkg.packageManager?.match(/^bun@(\d+\.\d+\.\d+)$/);
	return match?.[1] ?? null;
}

function parse(version: string): Version | null {
	const match = version.trim().match(RELEASE);
	if (!match) return null;
	return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) };
}

function installHint(pinned: string): string {
	return `Run \`bun upgrade\` (or pin exactly: \`curl -fsSL https://bun.sh/install | bash -s "bun-v${pinned}"\`).`;
}

export function checkBunVersion(local: string, pinned: string): BunVersionCheck {
	const have = parse(local);
	const want = parse(pinned);
	if (!have || !want) {
		return { kind: "fail", message: `Could not compare Bun versions (local "${local}", pinned "${pinned}").` };
	}
	if (have.major === want.major && have.minor === want.minor && have.patch === want.patch) return { kind: "ok" };

	const header = `Bun ${local} is installed but package.json pins bun@${pinned} (what CI runs).`;
	const sameMinor = have.major === want.major && have.minor === want.minor;
	if (sameMinor && have.patch > want.patch) {
		return { kind: "warn", message: `${header} A newer patch is usually fine, but results may differ from CI.` };
	}
	return { kind: "fail", message: `${header} ${installHint(pinned)}` };
}

async function main(): Promise<void> {
	const pkg = (await Bun.file(new URL("../package.json", import.meta.url)).json()) as { packageManager?: string };
	const pinned = pinnedBunVersion(pkg);
	if (!pinned) {
		console.error('Root package.json has no exact "packageManager": "bun@x.y.z" pin.');
		process.exit(1);
	}
	const result = checkBunVersion(Bun.version, pinned);
	if (result.kind === "fail") {
		console.error(`✖ ${result.message}`);
		process.exit(1);
	}
	if (result.kind === "warn") console.warn(`⚠ ${result.message}`);
}

if (import.meta.main) await main();

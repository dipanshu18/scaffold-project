#!/usr/bin/env bun
/**
 * Regenerates `generated/openapi.d.ts` from the committed spec snapshot.
 *
 * The snapshot (`generated/openapi-schema.json`) is written by the API app's
 * `openapi:dump` script, in-process. Both files are COMMITTED, so a change to the
 * API's contract shows up in review as a diff to the client's types.
 *
 *   bun run --filter @__SCOPE__/api openapi:dump && bun run --filter @__SCOPE__/api-client generate
 */
import { $ } from "bun";

/** Bun has no path module: a file URL resolves `..` and normalizes the separators. */
const schemaPath = Bun.fileURLToPath(new URL("../generated/openapi-schema.json", import.meta.url));
const typesPath = Bun.fileURLToPath(new URL("../generated/openapi.d.ts", import.meta.url));

if (!(await Bun.file(schemaPath).exists())) {
	console.error(`No spec snapshot at ${schemaPath}. Run the API's openapi:dump script first.`);
	process.exit(1);
}

// `--bun`: run the CLI on Bun, not the Node its shebang names.
await $`bunx --bun openapi-typescript ${schemaPath} -o ${typesPath}`;

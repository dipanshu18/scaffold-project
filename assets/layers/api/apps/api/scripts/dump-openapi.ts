#!/usr/bin/env bun
/**
 * Dumps the OpenAPI spec IN-PROCESS — no running server — to the api-client
 * package's committed snapshot, which its types are generated from.
 *
 *   bun run --filter @__SCOPE__/api openapi:dump
 *   bun run --filter @__SCOPE__/api-client generate
 */
import { createLogger } from "@__SCOPE__/logger";
import { createApp } from "@/app";

const log = createLogger("dump-openapi");
/** Bun has no path module: a file URL resolves `..` and normalizes the separators. */
const target = Bun.fileURLToPath(
	new URL("../../../packages/api-client/generated/openapi-schema.json", import.meta.url)
);

const response = await createApp().handle(new Request("http://localhost/openapi/json"));
if (!response.ok) {
	log.error("the spec route failed", { status: response.status });
	process.exit(1);
}

// Bun.write creates the parent directories, so there is no mkdir step.
await Bun.write(target, `${JSON.stringify(await response.json(), null, "\t")}\n`);
log.info("spec written", { target });

import type { App } from "@/app";
// scaffold:serve-imports

/**
 * What `Bun.serve` is given, behind a seam.
 *
 * A layer that needs to handle a request itself (a WebSocket engine) or raise a body
 * limit for its own routes inserts into `overrides`, which is merged AFTER the defaults
 * — so the inserted value wins without two object keys of the same name (the linter and
 * the compiler both reject that, and on a later edit it is easy to delete the wrong
 * one). Keeping this a function also means nothing is decided at import time.
 *
 * The return is deliberately loose (`Record<string, unknown>`): Bun's option type is an
 * XOR union of hostname/unix variants, and an inserted WebSocket handler carries the
 * engine's own data type. `server.ts` casts the merged object once, where those meet.
 */
export function serveOptions(app: App): Record<string, unknown> {
	// scaffold:serve-consts
	const overrides: Record<string, unknown> = {
		// scaffold:serve-overrides
	};
	return Object.assign({ fetch: app.fetch }, overrides);
}

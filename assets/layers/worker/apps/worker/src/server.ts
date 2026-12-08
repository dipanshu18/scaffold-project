import { createLogger } from "@__SCOPE__/logger";
import { handleRequest, type WorkerStatus } from "@/app";

/** Kept under the platform's SIGTERM → SIGKILL grace period. */
export const SHUTDOWN_DRAIN_TIMEOUT_MS = 10_000;

const log = createLogger("server");

/**
 * The health listener. The worker is internal-only — no public domain, no routes —
 * so this is the ONLY thing `Bun.serve` exposes.
 */
export function startServer(port: number, status: WorkerStatus): ReturnType<typeof Bun.serve> {
	const server = Bun.serve({ port, fetch: (request) => handleRequest(request, status) });
	log.info("health server listening", { port: server.port });
	return server;
}

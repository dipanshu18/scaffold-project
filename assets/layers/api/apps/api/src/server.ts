// scaffold:server-preamble (imports that must run before anything else, e.g. tracing)
import { createLogger, setLogLevel } from "@__SCOPE__/logger";
import { createApp } from "@/app";
import { getEnv } from "@/lib/env";
import { serveOptions } from "@/lib/serve";
// scaffold:server-imports

/**
 * Boot order matters and is deliberate:
 *   1. validate env (throws on a bad deploy config, failing the health check)
 *   2. build the app
 *   3. listen
 *   4. register shutdown
 * Tracing/instrumentation, when added, is imported ABOVE everything else in this
 * file so it starts before any code it instruments.
 */
const env = getEnv();
setLogLevel(env.LOG_LEVEL);
const log = createLogger("server");

const app = createApp();
// scaffold:server-startup
const server = Bun.serve({ port: env.PORT, ...serveOptions(app) } as Bun.Serve.Options<undefined>);
log.info("listening", { port: server.port, environment: env.DEPLOYMENT_ENVIRONMENT ?? "local" });

/** Kept under the platform's SIGTERM → SIGKILL grace period. */
const SHUTDOWN_DRAIN_TIMEOUT_MS = 10_000;
let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
	if (shuttingDown) return;
	shuttingDown = true;
	log.info("shutting down", { signal });
	const forced = setTimeout(() => process.exit(1), SHUTDOWN_DRAIN_TIMEOUT_MS);
	try {
		// Stop accepting, let in-flight requests finish. Close queues, sockets and the
		// database here too, in reverse order of how they were opened.
		await server.stop();
		// scaffold:server-shutdown
		clearTimeout(forced);
		process.exit(0);
	} catch (error) {
		log.error("error during shutdown", { message: error instanceof Error ? error.message : String(error) });
		process.exit(1);
	}
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

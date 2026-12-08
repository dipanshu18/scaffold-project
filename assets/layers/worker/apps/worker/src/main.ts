/**
 * Entry point — what the compiled binary runs, and what `bun run dev` watches.
 *
 * Boot order is deliberate: validate env first (a bad deploy config fails the health
 * check, not the first job), then start workers, then open the health port. Shutdown
 * drains in reverse: stop accepting probes, let BullMQ finish the jobs it is running,
 * close the queues and the shared Redis connection.
 */
import { createLogger, setLogLevel } from "@__SCOPE__/logger";
import { getEnv } from "@/lib/env";
import { SHUTDOWN_DRAIN_TIMEOUT_MS, startServer } from "@/server";
import { startWorkers, stopWorkers } from "@/workers";

const env = getEnv();
setLogLevel(env.LOG_LEVEL);
const log = createLogger("worker");

const workers = await startWorkers();
const server = startServer(env.PORT, { redis: workers.redis, workers: workers.workers });

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
	if (shuttingDown) return;
	shuttingDown = true;
	log.info("shutting down", { signal });
	const forced = setTimeout(() => process.exit(1), SHUTDOWN_DRAIN_TIMEOUT_MS);
	try {
		await server.stop();
		// BullMQ's close() waits for the jobs this worker is running, then releases them.
		await stopWorkers();
		clearTimeout(forced);
		process.exit(0);
	} catch (error) {
		log.error("error during shutdown", { message: error instanceof Error ? error.message : String(error) });
		process.exit(1);
	}
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

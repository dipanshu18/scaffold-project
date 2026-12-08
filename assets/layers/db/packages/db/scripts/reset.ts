/**
 * LOCAL ONLY: drops everything and re-runs every migration.
 *
 *   dotenv -e .env.local -- bun run --filter @__SCOPE__/db reset
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
	console.error("DATABASE_URL is not set");
	process.exit(1);
}

// Fails CLOSED: anything that names a deployed environment, or a host that is not
// this machine, is refused. A reset has no undo.
const host = new URL(DATABASE_URL).hostname;
if (process.env.DEPLOYMENT_ENVIRONMENT || !["localhost", "127.0.0.1", "::1"].includes(host)) {
	console.error(`Refusing to reset a non-local database (host "${host}").`);
	process.exit(1);
}

const client = postgres(DATABASE_URL, { max: 1 });
try {
	// The `drizzle` schema holds the migration ledger. Leaving it behind makes
	// `migrate` believe earlier migrations are applied and skip them.
	console.log("Dropping public + drizzle schemas…");
	await client`drop schema if exists public cascade`;
	await client`create schema public`;
	await client`drop schema if exists drizzle cascade`;

	console.log("Running migrations…");
	await migrate(drizzle(client), { migrationsFolder: Bun.fileURLToPath(new URL("../migrations", import.meta.url)) });
	console.log("Database reset complete.");
} catch (error) {
	console.error("Reset failed:", error);
	process.exitCode = 1;
} finally {
	await client.end();
}

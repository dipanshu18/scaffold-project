/**
 * Applies migrations, with a readable error.
 *
 * Also exported as `@__SCOPE__/db/migrate`, so a service's production entry can run it
 * as `<binary> migrate` — the migrator then ships inside the same artifact as the
 * code that needs the schema, and runs as that service's pre-deploy step.
 */
import { config } from "dotenv";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

config({ path: Bun.fileURLToPath(new URL("../../../.env.local", import.meta.url)), quiet: true });

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
	console.error("DATABASE_URL is not set");
	process.exit(1);
}

// Inside a compiled binary this module lives in a virtual filesystem, so the SQL
// ships as a `migrations/` directory beside the executable.
const migrationsFolder = import.meta.url.startsWith("file:///$bunfs/")
	? `${process.execPath.replace(/[^/]+$/, "")}migrations`
	: Bun.fileURLToPath(new URL("../migrations", import.meta.url));

const LOCK = "__SCOPE__:db:migrate";
const client = postgres(DATABASE_URL, { max: 1 });
let lockHeld = false;

try {
	// Several services may run this as their pre-deploy at once. A session lock makes
	// concurrent attempts wait instead of racing the migration ledger.
	await client`select pg_advisory_lock(hashtext(${LOCK}))`;
	lockHeld = true;
	console.log("Applying migrations…");
	await migrate(drizzle(client), { migrationsFolder });
	console.log("Migrations complete.");
} catch (error) {
	console.error("Migration failed:");
	console.error(error);
	process.exitCode = 1;
} finally {
	if (lockHeld) await client`select pg_advisory_unlock(hashtext(${LOCK}))`;
	await client.end();
}

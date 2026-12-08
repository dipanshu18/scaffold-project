import { drizzle } from "drizzle-orm/bun-sql";
import * as schema from "./schema";

export type DrizzleDb = ReturnType<typeof drizzle<typeof schema>>;

/** The transaction handle passed to `db.transaction((tx) => ...)`. */
export type DrizzleTx = Parameters<Parameters<DrizzleDb["transaction"]>[0]>[0];

/** Either the pool or an open transaction — anything that can run a statement. */
export type DrizzleExecutor = DrizzleDb | DrizzleTx;

let db: DrizzleDb | undefined;

/**
 * Lazy singleton. Nothing connects at import time, so importing a service in a test
 * or a script costs nothing until a query actually runs — and a unit test can
 * `spyOn(client, "getDb")` to hand in a fake.
 *
 * This is the one sanctioned env read in the package: a connection string has no
 * sensible injection point below the composition root.
 */
export function getDb(): DrizzleDb {
	if (db) return db;
	const url = Bun.env.DATABASE_URL;
	if (!url) throw new Error("DATABASE_URL is not set");
	db = drizzle({
		schema,
		connection: {
			url,
			// Close idle sockets before the server's idle timeout can.
			idleTimeout: 30,
			// Recycle long-lived sockets so a database restart cannot leave stale ones.
			maxLifetime: 60 * 30,
			// Fail fast on the initial connect instead of hanging.
			connectionTimeout: 30,
		},
	});
	return db;
}

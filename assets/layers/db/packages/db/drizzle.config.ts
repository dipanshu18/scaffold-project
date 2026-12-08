import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// Local dev: load the root .env.local. In CI and deploys the file is absent (a no-op)
// and already-set variables are never overridden, so injected env wins.
// `import.meta.dirname` is undefined here: drizzle-kit loads this file as CommonJS.
// `import.meta.url` survives that, and `new URL("../…")` is the path join Bun has no module for.
config({ path: Bun.fileURLToPath(new URL("../../.env.local", import.meta.url)), quiet: true });

export default defineConfig({
	dialect: "postgresql",
	schema: "./src/schema/index.ts",
	out: "./migrations",
	// `generate` never connects, so it works before any database exists; `studio` and
	// `push` do connect and need the real URL in .env.local.
	dbCredentials: { url: process.env.DATABASE_URL ?? "postgres://localhost/generate-only" },
});

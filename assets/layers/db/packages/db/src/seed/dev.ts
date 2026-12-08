/**
 * Development seed: enough data to click through the product locally.
 *
 *   dotenv -e .env.local -- bun run --filter @__SCOPE__/db seed:dev
 *
 * Rules for every seed:
 * - Idempotent: safe to run twice.
 * - Refuses to run against a deployed environment.
 * - Goes through the SERVICES, so seeded rows obey the same rules as real ones.
 * - Never invents a credential or an identifier for an external system — a made-up
 *   one becomes a stream of real calls against something that does not have it.
 */
import { NOTE_TITLE_TAKEN } from "../services/note.pure";
import { noteService } from "../services/note.service";

if (Bun.env.DEPLOYMENT_ENVIRONMENT || Bun.env.NODE_ENV === "production") {
	console.error("Refusing to seed development data into a deployed environment.");
	process.exit(1);
}

/** A fixed id keeps the seed idempotent and gives local tooling something stable to open. */
const DEV_WORKSPACE_ID = "00000000-0000-4000-8000-000000000001";

for (const title of ["Welcome", "Launch plan", "Open questions"]) {
	const result = await noteService.create(DEV_WORKSPACE_ID, { title, body: "" });
	if (!result.success && result.error !== NOTE_TITLE_TAKEN) {
		console.error(`Seeding "${title}" failed: ${result.error}`);
		process.exit(1);
	}
}

console.log("Development seed complete.");
process.exit(0);

import { Elysia } from "elysia";
import { healthModule } from "@/modules/v1/health/health.module";
import { notesModule } from "@/modules/v1/notes/notes.module";
// scaffold:v1-imports

/**
 * The composition root of the public API: one `.use()` per feature module. Layers add
 * theirs above the marker (health stays last so the chain always ends on a real call).
 */
export const v1Module = new Elysia({ name: "v1", prefix: "/api/v1" })
	.use(notesModule)
	// scaffold:v1-modules
	.use(healthModule);

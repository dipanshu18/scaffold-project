import { Elysia, t } from "elysia";

/** Liveness only — no dependencies, no auth, cheap enough to poll. The deploy health check targets this. */
export const healthModule = new Elysia({ name: "health", prefix: "/health", tags: ["Health"] }).get(
	"",
	() => ({ status: "ok" as const, timestamp: new Date().toISOString() }),
	{
		response: { 200: t.Object({ status: t.Literal("ok"), timestamp: t.String() }) },
		detail: { summary: "Health check", description: "Returns server health status" },
	}
);

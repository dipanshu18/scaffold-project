import { cors } from "@elysiajs/cors";
import { openapi } from "@elysiajs/openapi";
import { createLogger } from "@__SCOPE__/logger";
import { Elysia } from "elysia";
import { getEnv } from "@/lib/env";
import { renderError } from "@/lib/error-response.pure";
import { v1Module } from "@/modules/v1/v1.module";
// scaffold:app-imports

const log = createLogger("app");

function allowedOrigins(): string[] {
	return (getEnv().CORS_ORIGINS ?? "")
		.split(",")
		.map((origin) => origin.trim())
		.filter(Boolean);
}

/**
 * Builds the app. A FUNCTION, not a module-level constant, so tests construct a
 * fresh instance (`createApp().handle(new Request(...))`) and nothing reads env or
 * opens a connection at import time.
 */
export function createApp() {
	return (
		new Elysia()
			.use(cors({ origin: allowedOrigins(), credentials: true }))
			.use(openapi({ documentation: { info: { title: "API", version: "1.0.0" } } }))
			// The ONE place an error becomes an HTTP response. Handlers and services throw
			// an ApiError; nothing else builds an error body. The decision itself is pure
			// (lib/error-response.pure.ts) — this only applies it.
			.onError(({ code, error, set, request, path }) => {
				const rendered = renderError(code, error);
				if (rendered.log) {
					log[rendered.log.level](rendered.log.message, { method: request.method, path, ...rendered.log.context });
				}
				set.status = rendered.status;
				return rendered.body;
			})
			// scaffold:app-plugins
			.use(v1Module)
	);
}

export type App = ReturnType<typeof createApp>;

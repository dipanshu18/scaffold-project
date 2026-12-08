import { ApiError } from "@/errors";

/**
 * Decides what an error becomes on the wire, and what gets logged about it. Pure:
 * `onError` in app.ts applies the result, so every branch here is testable with a
 * plain value and no HTTP.
 */
export type ErrorBody = { error: string; message: string } & Record<string, unknown>;
export type ErrorLog = { level: "warn" | "error"; message: string; context: Record<string, unknown> };
export type RenderedError = { status: number; body: ErrorBody; log?: ErrorLog };

const MAX_LOGGED_VALIDATION_ISSUES = 10;
const INTERNAL: ErrorBody = { error: "INTERNAL", message: "Internal server error" };

/** Which part of the exchange failed validation. "response" means OUR schema was violated — a server bug. */
function validationTarget(error: unknown): string {
	const type = (error as { type?: unknown }).type;
	return typeof type === "string" ? type : "unknown";
}

/** `path: message` per failing field. Never the offending VALUE — that is the caller's data. */
function validationIssues(error: unknown): string[] {
	const all = (error as { all?: unknown }).all;
	if (!Array.isArray(all)) return [];
	return all.slice(0, MAX_LOGGED_VALIDATION_ISSUES).map((issue) => {
		const { path, message } = issue as { path?: unknown; message?: unknown };
		const where = typeof path === "string" && path !== "" ? path : "(root)";
		return `${where}: ${typeof message === "string" ? message : "invalid"}`;
	});
}

function renderApiError(error: ApiError): RenderedError {
	// A 5xx never tells the client why: the reason is logged and the body is opaque.
	if (error.status >= 500) {
		return {
			status: error.status,
			body: { ...INTERNAL, error: error.errorCode },
			log: { level: "error", message: "request failed", context: { cause: error.message } },
		};
	}
	return { status: error.status, body: { ...error.details, error: error.errorCode, message: error.message } };
}

export function renderError(code: string | number, error: unknown): RenderedError {
	if (error instanceof ApiError) return renderApiError(error);
	if (code === "VALIDATION") {
		return {
			status: 400,
			body: { error: "VALIDATION", message: "Validation error" },
			log: {
				level: "warn",
				message: "request validation failed",
				context: { on: validationTarget(error), issues: validationIssues(error) },
			},
		};
	}
	if (code === "NOT_FOUND") return { status: 404, body: { error: "NOT_FOUND", message: "Not found" } };
	// Log the cause: a bare 500 with no server-side reason is undebuggable.
	return {
		status: 500,
		body: INTERNAL,
		log: {
			level: "error",
			message: "unhandled request error",
			context: {
				code,
				cause: error instanceof Error ? error.message : String(error),
				stack: error instanceof Error ? error.stack : undefined,
			},
		},
	};
}

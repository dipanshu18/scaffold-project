/**
 * The error vocabulary of the HTTP API. A handler or service THROWS one of these;
 * the global `onError` in app.ts renders it as `{ error, message, ...details }`.
 *
 * `ErrorCode` is the machine-readable half of that contract — clients branch on it,
 * so a code is never renamed, and a new one is added here first (which makes every
 * `Record<ErrorCode, …>` table fail to typecheck until it handles the new member).
 */
export type ErrorCode =
	| "BAD_REQUEST"
	| "UNAUTHORIZED"
	| "FORBIDDEN"
	| "NOT_FOUND"
	| "CONFLICT"
	| "VALIDATION"
	| "RATE_LIMITED"
	| "INTERNAL";

export class ApiError extends Error {
	constructor(
		public readonly status: number,
		public readonly errorCode: ErrorCode,
		message: string,
		public readonly details?: Record<string, unknown>
	) {
		super(message);
		this.name = new.target.name;
	}
}

export class BadRequestError extends ApiError {
	constructor(message = "Bad request", details?: Record<string, unknown>) {
		super(400, "BAD_REQUEST", message, details);
	}
}

export class UnauthorizedError extends ApiError {
	constructor(message = "Unauthorized", details?: Record<string, unknown>) {
		super(401, "UNAUTHORIZED", message, details);
	}
}

export class ForbiddenError extends ApiError {
	constructor(message = "Forbidden", details?: Record<string, unknown>) {
		super(403, "FORBIDDEN", message, details);
	}
}

export class NotFoundError extends ApiError {
	constructor(message = "Not found", details?: Record<string, unknown>) {
		super(404, "NOT_FOUND", message, details);
	}
}

export class ConflictError extends ApiError {
	constructor(message = "Conflict", details?: Record<string, unknown>) {
		super(409, "CONFLICT", message, details);
	}
}

export class TooManyRequestsError extends ApiError {
	constructor(message = "Too many requests", details?: Record<string, unknown>) {
		super(429, "RATE_LIMITED", message, details);
	}
}

/** The message is logged and replaced: a 500 never tells the client why. */
export class InternalError extends ApiError {
	constructor(message = "Internal server error", details?: Record<string, unknown>) {
		super(500, "INTERNAL", message, details);
	}
}

/**
 * The return type of every operation that can fail for a reason the caller should
 * handle: DB services, external SDK calls, workflows. Such functions never throw —
 * they return `ok(data)` or `err(message)`, and the type system makes the caller
 * look at `success` before touching `data`.
 *
 * Throwing is reserved for the edges that own a failure channel: an HTTP handler
 * throws an ApiError the global handler renders, a queue processor throws so the
 * queue retries.
 */
export type SuccessResult<Success> = { success: true; data: Success };
/**
 * `detail` is DIAGNOSTIC ONLY (e.g. the Postgres cause behind a friendly message).
 * {@link errWithDetail} attaches it non-enumerably, so it never serializes into an
 * HTTP response and never changes a `toEqual` — read it explicitly or not at all.
 */
export type ErrorResult<Error = string> = { success: false; error: Error; readonly detail?: string };
export type Result<Success, Error = string> = SuccessResult<Success> | ErrorResult<Error>;
export type AsyncResult<Success, Error = string> = Promise<Result<Success, Error>>;

export function ok<T>(data: T): SuccessResult<T> {
	return { success: true, data };
}

export function err(error: unknown): ErrorResult<string> {
	return {
		success: false,
		error: error instanceof Error ? error.message : String(error),
	};
}

/** An error result whose `error` stays user-safe while `detail` keeps the real cause for logs and job failures. */
export function errWithDetail(error: string, detail: string): ErrorResult<string> {
	const result: ErrorResult<string> = { success: false, error };
	if (detail && detail !== error) Object.defineProperty(result, "detail", { value: detail, enumerable: false });
	return result;
}

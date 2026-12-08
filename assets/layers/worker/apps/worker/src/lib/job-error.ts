import type { ErrorResult } from "@__SCOPE__/types/result";

/**
 * The error a processor throws when a `Result` from a lower layer failed.
 *
 * `throw new Error(result.error)` loses the step, and "Something went wrong" in a
 * failed job is undebuggable a day later. The step names WHAT failed; `detail` carries
 * the cause hidden from users (the Postgres error behind a friendly message), attached
 * by `errWithDetail`.
 */
export function resultError(step: string, result: ErrorResult): Error {
	return new Error(result.detail ? `${step}: ${result.error} [${result.detail}]` : `${step}: ${result.error}`);
}

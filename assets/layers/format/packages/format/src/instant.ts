/**
 * What a formatter accepts as "a moment": an ISO string off the wire, epoch
 * milliseconds, or a `Date` — and the absent values a nullable column produces.
 *
 * The server sends instants, never pre-rendered labels: a label like "14m ago" is
 * stale the moment it is cached (a persisted mobile query cache repaints it the next
 * morning), so formatting happens at render time from the raw instant.
 */
export type InstantInput = string | number | Date | null | undefined;

/** The instant `value` names, or `null` when it is absent or unparseable — callers render `""` for that. */
export function toInstant(value: InstantInput): Date | null {
	if (value === null || value === undefined || value === "") return null;
	const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
	return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * BullMQ reserves `:` in its Redis keys, so a job-id component is URI-encoded before
 * the parts are joined with `-`. A raw namespaced id (`tenant:123`) would otherwise
 * split into different key segments and collide with another job's key.
 *
 * Pure: no clock, no I/O. An empty component is refused here rather than shipped as
 * an id that can never match anything.
 */
export const JOB_ID_DELIMITER = "-";

export function jobId(...parts: readonly string[]): string {
	if (parts.length === 0) throw new Error("job id needs at least one component");
	if (parts.some((part) => part === "")) throw new Error("job id components must be non-empty");
	return parts.map((part) => encodeURIComponent(part)).join(JOB_ID_DELIMITER);
}

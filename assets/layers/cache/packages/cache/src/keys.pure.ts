/**
 * Cache-key conventions. Pure: no I/O, no env, safe to import anywhere — a caller can
 * derive the key it is about to read or invalidate.
 *
 * A key is a NAMESPACE plus `:`-joined segments, following the Redis convention:
 *
 *     org:acme:invoices:page:2
 *
 * - The namespace is the subsystem ("org", "invoice"), so "everything for one tenant"
 *   or "everything this subsystem owns" is one SCAN pattern — and a flush is a reviewable
 *   list rather than the whole database.
 * - Segments are ids and page markers the server minted, never user-typed text: a search
 *   string belongs in a hash of the normalised query, not in the key, where it would be
 *   unbounded and ambiguous.
 * - Redis reserves `:` as the conventional separator, so a segment may not contain one.
 */
import { err, ok, type Result } from "@__SCOPE__/types/result";

const SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const MAX_SEGMENT_LENGTH = 128;
const MAX_KEY_LENGTH = 512;

export const INVALID_CACHE_KEY = "Invalid cache key segment";

/** Joins a namespace and its segments into `ns:a:b`. Refuses empty/invalid segments. */
export function cacheKey(namespace: string, ...segments: string[]): Result<string> {
	const parts = [namespace, ...segments];
	for (const part of parts) {
		if (part.length > MAX_SEGMENT_LENGTH || !SEGMENT.test(part) || part.includes("..")) return err(INVALID_CACHE_KEY);
	}
	const key = parts.join(":");
	return key.length > MAX_KEY_LENGTH ? err(INVALID_CACHE_KEY) : ok(key);
}

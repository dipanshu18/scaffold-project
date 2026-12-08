/**
 * How long a cached value lives. A TTL is not a tuning knob: it bounds how long a
 * stale read can outlive the write that should have invalidated it, and it is the
 * reason the compose Redis can use `noeviction` without leaking memory.
 *
 * Defaults are short on purpose. A cache entry with no expiry is a second database
 * with worse guarantees.
 */

/** Long enough to hide a burst of identical requests, short enough to notice an edit. */
export const DEFAULT_TTL_SECONDS = 60;
/** A day: anything hotter should be recomputed, anything colder does not belong in Redis. */
export const MAX_TTL_SECONDS = 24 * 60 * 60;

/** Clamps a requested lifetime into [1, max]; a missing, zero or negative value gets the default. */
export function resolveTtl(requested?: number): number {
	if (requested === undefined || !Number.isFinite(requested) || requested <= 0) return DEFAULT_TTL_SECONDS;
	return Math.min(Math.floor(requested), MAX_TTL_SECONDS);
}

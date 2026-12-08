/**
 * Which unit a relative label uses, and how many of it. Pure arithmetic so the
 * thresholds are testable without an `Intl` implementation: the formatter below only
 * renders what this decides.
 *
 * Buckets FLOOR rather than round, so "59 minutes ago" never becomes "60 minutes ago",
 * and "23 hours" never becomes a day early. Under 45 seconds is "now": at that distance
 * an exact number reads as false precision.
 */
export type RelativeTimeUnit = "minute" | "hour" | "day" | "week" | "month" | "year";

export type RelativeTimeBucket = "now" | { readonly value: number; readonly unit: RelativeTimeUnit };

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;
const MONTH = 30 * DAY;
const YEAR = 365 * DAY;

/** `deltaMs` is `instant - now`: negative in the past, positive in the future. */
export function relativeTimeBucket(deltaMs: number): RelativeTimeBucket {
	const abs = Math.abs(deltaMs);
	const sign = deltaMs < 0 ? -1 : 1;
	const value = (unitMs: number, max: number): number => sign * Math.min(max, Math.max(1, Math.floor(abs / unitMs)));

	if (abs < 45 * SECOND) return "now";
	if (abs < HOUR) return { value: value(MINUTE, 59), unit: "minute" };
	if (abs < DAY) return { value: value(HOUR, 23), unit: "hour" };
	if (abs < WEEK) return { value: value(DAY, 6), unit: "day" };
	if (abs < MONTH) return { value: value(WEEK, 4), unit: "week" };
	if (abs < YEAR) return { value: value(MONTH, 11), unit: "month" };
	return { value: value(YEAR, Number.POSITIVE_INFINITY), unit: "year" };
}

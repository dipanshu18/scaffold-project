/**
 * Converting between instants and wall-clock time in a NAMED time zone, using only
 * `Intl.DateTimeFormat` — no date library, no `Temporal`, nothing the host's own zone
 * can leak into (this file never calls a local-time `Date` getter).
 *
 * The one hard direction is wall time → instant, because a wall time is not always a
 * single instant:
 *
 * - In a spring-forward GAP (02:30 on a New York DST morning) it names no instant.
 *   It resolves FORWARD by the gap's length (→ 03:30), the rule `Temporal` calls
 *   "compatible". For a day whose midnight is skipped (Santiago, Havana, Beirut) that
 *   is exactly the first instant of the day.
 * - In a fall-back OVERLAP (01:30 twice) it names two. It resolves to the EARLIER.
 *
 * Assumes a zone changes offset at most once within ±1 day of the wall time, which
 * holds for every zone in the IANA database.
 */
import type { TimeZone } from "./display-context";
import { dateTimeFormat } from "./intl-cache";

/** A day on the calendar, independent of any zone. `month` is 1–12. */
export type CalendarDate = { readonly year: number; readonly month: number; readonly day: number };

/** A wall-clock reading. `hour` is 0–23. */
export type WallTime = CalendarDate & {
	readonly hour: number;
	readonly minute: number;
	readonly second: number;
	readonly millisecond: number;
};

const DAY_MS = 86_400_000;

/**
 * Parsing locale, not a display one: Latin digits and a 0–23 hour cycle whatever the
 * user's language is, so `Number()` can read the parts back.
 */
const PARSE_LOCALE = "en-US-u-nu-latn";
const PARTS_OPTIONS: Intl.DateTimeFormatOptions = {
	year: "numeric",
	month: "numeric",
	day: "numeric",
	hour: "numeric",
	minute: "numeric",
	second: "numeric",
	hourCycle: "h23",
};

type NumericPart = "year" | "month" | "day" | "hour" | "minute" | "second";

/** The wall clock in `timeZone` at `instant`. */
export function wallTimeAt(instant: Date, timeZone: TimeZone): WallTime {
	const parts = dateTimeFormat(PARSE_LOCALE, timeZone, PARTS_OPTIONS).formatToParts(instant);
	const read = (type: NumericPart): number => Number(parts.find((part) => part.type === type)?.value);
	return {
		year: read("year"),
		month: read("month"),
		day: read("day"),
		hour: read("hour"),
		minute: read("minute"),
		second: read("second"),
		millisecond: instant.getUTCMilliseconds(),
	};
}

/** The calendar day `instant` falls on in `timeZone`. */
export function calendarDateAt(instant: Date, timeZone: TimeZone): CalendarDate {
	const { year, month, day } = wallTimeAt(instant, timeZone);
	return { year, month, day };
}

/** A wall time read as if it were UTC — the arithmetic currency of this file. */
function wallAsUtcMs(wall: WallTime): number {
	return Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second, wall.millisecond);
}

/** How far `timeZone` is ahead of UTC at `instantMs` (negative west of Greenwich). Second precision, so LMT offsets work. */
export function utcOffsetMs(instantMs: number, timeZone: TimeZone): number {
	return wallAsUtcMs(wallTimeAt(new Date(instantMs), timeZone)) - instantMs;
}

/** The instant a wall-clock reading in `timeZone` names, resolving gaps forward and overlaps to the earlier instant. */
export function zonedInstant(wall: WallTime, timeZone: TimeZone): Date {
	const target = wallAsUtcMs(wall);
	// The offsets in force a day either side bracket any single transition near `wall`.
	const offsetBefore = utcOffsetMs(target - DAY_MS, timeZone);
	const offsetAfter = utcOffsetMs(target + DAY_MS, timeZone);
	const candidates = [...new Set([target - offsetBefore, target - offsetAfter])]
		.filter((instantMs) => wallAsUtcMs(wallTimeAt(new Date(instantMs), timeZone)) === target)
		.sort((a, b) => a - b);
	const [earliest] = candidates;
	// No candidate reads back as `wall`: it fell in a gap. Applying the offset from
	// BEFORE the jump lands the same distance past it — the "compatible" resolution.
	return new Date(earliest ?? target - offsetBefore);
}

/** `date` moved by whole calendar days. Calendar arithmetic, never `± 24h`: a DST day is 23 or 25 hours long. */
export function addCalendarDays(date: CalendarDate, days: number): CalendarDate {
	const moved = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
	return { year: moved.getUTCFullYear(), month: moved.getUTCMonth() + 1, day: moved.getUTCDate() };
}

export function isSameCalendarDate(a: CalendarDate, b: CalendarDate): boolean {
	return a.year === b.year && a.month === b.month && a.day === b.day;
}

/** 0 = Sunday … 6 = Saturday — a property of the calendar date, not of any zone. */
export function dayOfWeek(date: CalendarDate): number {
	return new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay();
}

/** The first instant of `date` in `timeZone`: local midnight, or the moment after a DST jump that skipped it. */
export function startOfCalendarDate(date: CalendarDate, timeZone: TimeZone): Date {
	return zonedInstant({ ...date, hour: 0, minute: 0, second: 0, millisecond: 0 }, timeZone);
}

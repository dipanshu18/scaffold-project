/**
 * Day and week boundaries in a given time zone, as the instants an API filters by.
 *
 * "Today" belongs to somebody's calendar — a shop's day is its own, not UTC's — and
 * the server has no way to guess whose. So the client turns the calendar day into a
 * pair of instants and sends those; the server compares timestamps and never needs a
 * zone. Windows are HALF-OPEN `[from, to)`: yesterday's `to` is exactly today's
 * `from`, so an event in the last millisecond of a day is counted once and only once.
 *
 * Windows depend on the calendar day only, never on the time of day `now` holds, so
 * recomputing one every render yields the same strings — and so the same query-cache
 * key. They are ISO strings for that reason, and because that is what goes on the wire.
 *
 * Every boundary is built by calendar arithmetic on the day, then converted to an
 * instant in the zone. Nothing here adds 24 hours: a DST day is 23 or 25 hours long
 * (23.5 on Lord Howe Island), and a day whose midnight is skipped starts at 01:00.
 */
import type { TimeZone, ZonedClock } from "./display-context";
import { addCalendarDays, calendarDateAt, dayOfWeek, isSameCalendarDate, startOfCalendarDate } from "./zoned-time";

/** A half-open `[from, to)` range of instants, as ISO strings. */
export type InstantWindow = { readonly from: string; readonly to: string };

export const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** The first instant of the day `now` falls on in the clock's zone. */
export function localDayStart(clock: ZonedClock): Date {
	return startOfCalendarDate(calendarDateAt(clock.now, clock.timeZone), clock.timeZone);
}

/**
 * Whether two instants fall on the same calendar day in `timeZone`. All of year,
 * month and day are compared: the same date a year apart is not the same day.
 */
export function isSameLocalDay(a: Date, b: Date, timeZone: TimeZone): boolean {
	return isSameCalendarDate(calendarDateAt(a, timeZone), calendarDateAt(b, timeZone));
}

/**
 * The whole calendar day `offsetDays` from today: `0` is today, `-1` yesterday.
 * A day the zone skipped entirely (Samoa, 30 Dec 2011) is an empty window.
 */
export function localDayWindow(clock: ZonedClock, offsetDays = 0): InstantWindow {
	const day = addCalendarDays(calendarDateAt(clock.now, clock.timeZone), offsetDays);
	return {
		from: startOfCalendarDate(day, clock.timeZone).toISOString(),
		to: startOfCalendarDate(addCalendarDays(day, 1), clock.timeZone).toISOString(),
	};
}

/**
 * The whole week containing `now`, starting on `weekStartsOn` (Monday unless the
 * product says otherwise — on a Monday-start week, Sunday is the LAST day of the week
 * that is ending, not the first of a new one). For "week to date", clamp `to` to
 * `localDayWindow(clock).to` so the figure ends where today's figures do.
 */
export function localWeekWindow(clock: ZonedClock, weekStartsOn: Weekday = "monday"): InstantWindow {
	const today = calendarDateAt(clock.now, clock.timeZone);
	const sinceStart = (dayOfWeek(today) - WEEKDAYS.indexOf(weekStartsOn) + 7) % 7;
	const first = addCalendarDays(today, -sinceStart);
	return {
		from: startOfCalendarDate(first, clock.timeZone).toISOString(),
		to: startOfCalendarDate(addCalendarDays(first, 7), clock.timeZone).toISOString(),
	};
}

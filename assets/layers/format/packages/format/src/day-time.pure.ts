/**
 * Calendar-day comparisons for display labels. Pure: the caller supplies the two days,
 * so a test does not need a clock or a time zone.
 */
import type { CalendarDate } from "./zoned-time";

const DAY_MS = 86_400_000;

/** `day - today` in whole calendar days: -1 yesterday, 0 today, 1 tomorrow. */
export function calendarDayOffset(day: CalendarDate, today: CalendarDate): number {
	const asUtc = (date: CalendarDate): number => Date.UTC(date.year, date.month - 1, date.day);
	return Math.round((asUtc(day) - asUtc(today)) / DAY_MS);
}

/** Whether two calendar days fall in the same year (a label can omit the year when they do). */
export function isSameCalendarYear(a: CalendarDate, b: CalendarDate): boolean {
	return a.year === b.year;
}

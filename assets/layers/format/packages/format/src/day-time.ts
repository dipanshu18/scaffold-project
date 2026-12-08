/**
 * Day labels — "Today", "Yesterday", "Thu, Mar 12", "Mar 12, 2025" — in the viewer's
 * zone and language. The near days go through `Intl.RelativeTimeFormat` so they are
 * translated; farther dates are formatted from the calendar, never from arithmetic on
 * a formatted string.
 */
import { formatClockTime } from "./clock";
import type { DisplayContext } from "./display-context";
import { calendarDayOffset, isSameCalendarYear } from "./day-time.pure";
import { dateTimeFormat } from "./intl-cache";
import { calendarDateAt } from "./zoned-time";

const dayFormatters = new Map<string, Intl.RelativeTimeFormat>();

function relativeDayFormat(locale: string): Intl.RelativeTimeFormat {
	let formatter = dayFormatters.get(locale);
	if (!formatter) {
		formatter = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
		dayFormatters.set(locale, formatter);
	}
	return formatter;
}

/**
 * The day `instant` falls on, relative to the context's "today": today, yesterday and
 * tomorrow by name; the rest of the current year as "Thu, Mar 12"; another year with
 * the year attached, because "Mar 12" alone would be ambiguous.
 */
export function formatDayLabel(instant: Date, context: DisplayContext): string {
	const day = calendarDateAt(instant, context.timeZone);
	const today = calendarDateAt(context.now, context.timeZone);
	const offset = calendarDayOffset(day, today);

	if (offset >= -1 && offset <= 1) return relativeDayFormat(context.locale).format(offset, "day");
	if (Math.abs(offset) < 7) {
		return dateTimeFormat(context.locale, context.timeZone, {
			weekday: "short",
			month: "short",
			day: "numeric",
		}).format(instant);
	}
	return dateTimeFormat(context.locale, context.timeZone, {
		...(isSameCalendarYear(day, today) ? {} : { year: "numeric" }),
		month: "short",
		day: "numeric",
	}).format(instant);
}

/** The day label plus the wall-clock time: "Today, 2:45 PM". */
export function formatDayTime(instant: Date, context: DisplayContext): string {
	return `${formatDayLabel(instant, context)}, ${formatClockTime(instant, context)}`;
}

/**
 * Wall-clock times in the context's zone and language.
 *
 * The 12/24-hour split, noon and midnight, the meridiem and its position are the
 * locale's job, so nothing here does hour arithmetic: `Intl` renders the parts and
 * these functions only adjust the presentation of the parts it returns.
 */
import type { DisplayContext } from "./display-context";
import { dateTimeFormat } from "./intl-cache";
import { wallTimeAt } from "./zoned-time";

const CLOCK_OPTIONS: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" };

/**
 * Newer ICU puts a NARROW no-break space (U+202F) before "PM"; older ICU, and some
 * runtimes, a regular one. A server render and a client hydration on different ICU
 * builds would then disagree byte-for-byte, so every space-like separator becomes a
 * plain space.
 */
function plainSpaces(text: string): string {
	return text.replace(/[  ]/gu, " ");
}

/** "2:45 PM" (en-US), "14:45" (en-GB, de-DE). */
export function formatClockTime(instant: Date, context: Pick<DisplayContext, "timeZone" | "locale">): string {
	return plainSpaces(dateTimeFormat(context.locale, context.timeZone, CLOCK_OPTIONS).format(instant));
}

/**
 * The compact form for tight rows: lowercase, no space before the meridiem, and no
 * minutes when they are zero — "2pm", "2:30pm", "10am". A 24-hour locale has no
 * meridiem, and "15:00" losing its minutes would leave a bare "15", so there the
 * minutes always stay.
 */
export function formatCompactClockTime(instant: Date, context: Pick<DisplayContext, "timeZone" | "locale">): string {
	const parts = dateTimeFormat(context.locale, context.timeZone, CLOCK_OPTIONS).formatToParts(instant);
	if (!parts.some((part) => part.type === "dayPeriod")) return plainSpaces(parts.map((part) => part.value).join(""));

	const dropMinutes = wallTimeAt(instant, context.timeZone).minute === 0;
	const kept: string[] = [];
	for (const [index, part] of parts.entries()) {
		const next = parts[index + 1];
		if (part.type === "literal" && next?.type === "dayPeriod") continue;
		if (dropMinutes && (part.type === "minute" || (part.type === "literal" && next?.type === "minute"))) continue;
		kept.push(part.type === "dayPeriod" ? part.value.toLowerCase() : part.value);
	}
	return plainSpaces(kept.join(""));
}

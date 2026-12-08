/**
 * "14 minutes ago", "in 3 hours", "yesterday" — rendered by `Intl.RelativeTimeFormat`
 * in the viewer's language, from the instant and the clock the caller passes in.
 *
 * Never compute this on the server and store it: the label is stale as soon as it is
 * cached (a persisted mobile cache would still say "14m ago" the next morning). Send
 * the raw instant; format at render time.
 */
import type { DisplayContext } from "./display-context";
import { type InstantInput, toInstant } from "./instant";
import { relativeTimeBucket } from "./relative-time.pure";

const formatters = new Map<string, Intl.RelativeTimeFormat>();

function relativeFormat(locale: string, style: "long" | "short"): Intl.RelativeTimeFormat {
	const key = `${locale}|${style}`;
	let formatter = formatters.get(key);
	if (!formatter) {
		// numeric: "auto" renders "yesterday" / "today" instead of "1 day ago" / "0 days ago".
		formatter = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style });
		formatters.set(key, formatter);
	}
	return formatter;
}

export type RelativeTimeOptions = {
	/** "short" for dense rows ("2 min. ago"); "long" for prose. */
	readonly style?: "long" | "short";
};

/** An empty string for an absent or unparseable value — callers render it directly. */
export function formatRelativeTime(
	input: InstantInput,
	context: Pick<DisplayContext, "now" | "locale">,
	options: RelativeTimeOptions = {}
): string {
	const instant = toInstant(input);
	if (!instant) return "";
	const formatter = relativeFormat(context.locale, options.style ?? "long");
	const bucket = relativeTimeBucket(instant.getTime() - context.now.getTime());
	// `format(0, "second")` is "now" in every locale — one word, not "0 seconds".
	return bucket === "now" ? formatter.format(0, "second") : formatter.format(bucket.value, bucket.unit);
}

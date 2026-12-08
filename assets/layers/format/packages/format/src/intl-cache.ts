/**
 * `Intl.DateTimeFormat` construction is the expensive part of formatting (it loads
 * locale and zone data); `format()` on an existing instance is cheap. A list of a few
 * hundred rows would otherwise build a few hundred formatters per render.
 *
 * The cache is bounded by the distinct (locale, zone, options) triples the code uses —
 * a handful per app — so it never needs eviction. It fills lazily; importing this
 * module does nothing.
 */
const formatters = new Map<string, Intl.DateTimeFormat>();

export function dateTimeFormat(
	locale: string,
	timeZone: string,
	options: Readonly<Intl.DateTimeFormatOptions>
): Intl.DateTimeFormat {
	const key = `${locale}|${timeZone}|${JSON.stringify(options)}`;
	let formatter = formatters.get(key);
	if (!formatter) {
		formatter = new Intl.DateTimeFormat(locale, { ...options, timeZone });
		formatters.set(key, formatter);
	}
	return formatter;
}

# Format (@__SCOPE__/format)

Framework-free display formatting shared by web, mobile and the server: relative time,
clock times, day labels and zone-safe day/week boundaries. No React, no date library, no
host time zone.

## Commands

```bash
bun run --filter @__SCOPE__/format test
bun run --filter @__SCOPE__/format typecheck
```

## Layout

```
src/
  display-context.ts   # parseTimeZone / parseLocale / createDisplayContext (branded, Result)
  instant.ts           # toInstant(): string | number | Date | null → Date | null
  zoned-time.ts        # wall time ↔ instant in a named zone, calendar arithmetic
  local-day.ts         # half-open day and week windows as ISO instants
  clock.ts             # formatClockTime / formatCompactClockTime
  relative-time.ts     # "2 minutes ago" via Intl.RelativeTimeFormat
  day-time.ts          # "today" / "Fri, Mar 14" / "Mar 12, 2024"
  intl-cache.ts        # one Intl formatter per (locale, zone, options)
  *.pure.ts            # the thresholds and comparisons, tested without ICU
```

## Usage

```ts
import { createDisplayContext } from "@__SCOPE__/format/display-context";
import { formatRelativeTime } from "@__SCOPE__/format/relative-time";
import { localDayWindow } from "@__SCOPE__/format/local-day";

const built = createDisplayContext({ now: new Date(), timeZone, locale });
if (!built.success) … // a bad stored zone is handled once, at the boundary

const label = formatRelativeTime(row.updatedAt, built.data); // "2 minutes ago"
const window = localDayWindow(built.data, -1);               // { from, to } ISO instants
```

## Rules

- **Every formatter takes a `DisplayContext` (or the subset it needs).** `now`, the time
  zone and the locale are injected, never read from the host: a server render and a
  client hydration on a different zone would otherwise disagree, and no test could fix
  the host's `TZ`.
- **Zone and locale are branded.** `parseTimeZone` / `parseLocale` are the only
  constructors, they canonicalise and reject what `Intl` would throw on, so downstream
  formatters never throw. A stored zone is parsed once, at the boundary, as a `Result`.
- **Send instants, format at render time.** A stored "14m ago" is stale the moment it is
  cached; every label here takes the raw instant.
- **Day windows are half-open ISO instants** (`[from, to)`), built by calendar
  arithmetic, never `± 24h`: a DST day is 23 or 25 hours long and a day whose midnight is
  skipped starts at 01:00. Yesterday's `to` is exactly today's `from`.
- **Do not assert the host time zone anywhere.** Tests pin an explicit zone and a fixed
  `now`; that is what makes them deterministic.
- **Lower-case is not a bug.** `Intl.RelativeTimeFormat` returns "today"/"yesterday" in
  lower case for English; capitalise with CSS (`::first-letter`) at the call site rather
  than editing the locale's words.
- **No `process.env`, no `Date.now()` in a formatter.** The clock is passed in.
- **Add a pure helper when the decision is testable without ICU** (`relative-time.pure.ts`,
  `day-time.pure.ts`), and keep the formatter a renderer of that decision.

## Not wired

- **Duration and number formatting** — add `formatDuration`/`formatNumber` here when a
  second surface needs them; they follow the same `DisplayContext` injection.
- **A date picker's calendar** — this package formats values; it does not own widget
  state.

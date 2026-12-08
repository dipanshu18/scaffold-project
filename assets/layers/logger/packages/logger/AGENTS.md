# Logger (@__SCOPE__/logger)

Structured JSON-lines logging for every server process. One line per event, fields instead of prose.

## Usage

```ts
import { createLogger, setLogLevel } from "@__SCOPE__/logger";

setLogLevel(env.LOG_LEVEL); // once, at boot

const log = createLogger("invoices");
log.info("invoice sent", { invoiceId, attempt });
```

## Rules

- **This is the only module that touches the console.** Server apps set biome's `noConsole` to an error and log through here. CLI scripts that print for a human may use `console`.
- **Log ids, counts and codes.** Never a request body, a token, or a person's data.
- **Put the cause in a named field** (`cause`, `reason`), never `message` — `message`, `level`, `logger` and `time` are reserved and always win.
- **No environment reads.** The app sets the level; a shipping backend replaces the sink with `setLogSink`.
- **Tests capture, they do not silence**: `setLogSink((line) => lines.push(line))`, assert, then `setLogSink(undefined)`.

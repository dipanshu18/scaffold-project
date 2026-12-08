/**
 * Structured logging: one JSON object per line, so a log platform can index the
 * fields instead of regex-ing prose. This is the ONE module allowed to touch the
 * console — server apps turn biome's `noConsole` into an error and log through here.
 *
 * Log ids, counts and codes. Never log a request body, a token, or a person's data.
 *
 * It reads no environment: the app sets the level once at boot (`setLogLevel`), and
 * a tracing/log-shipping backend, when adopted, replaces the sink (`setLogSink`).
 */
export type LogLevel = "debug" | "info" | "warn" | "error";
export type LogContext = Record<string, unknown>;
export type LogLine = LogContext & { level: LogLevel; logger: string; message: string; time: string };

export interface Logger {
	debug(message: string, context?: LogContext): void;
	info(message: string, context?: LogContext): void;
	warn(message: string, context?: LogContext): void;
	error(message: string, context?: LogContext): void;
}

const SEVERITY = { debug: 10, info: 20, warn: 30, error: 40 } as const satisfies Record<LogLevel, number>;

export type LogSink = (line: LogLine) => void;

const consoleSink: LogSink = (line) => {
	const text = JSON.stringify(line);
	// biome-ignore lint/suspicious/noConsole: the one sanctioned console writer.
	if (line.level === "error" || line.level === "warn") console.error(text);
	// biome-ignore lint/suspicious/noConsole: the one sanctioned console writer.
	else console.log(text);
};

let sink: LogSink = consoleSink;
let threshold: LogLevel = "info";

/** Called once at boot with the validated env; tests leave the default. */
export function setLogLevel(level: LogLevel): void {
	threshold = level;
}

/** Replace where lines go — a test capturing them, or a shipping backend. `undefined` restores the console. */
export function setLogSink(next: LogSink | undefined): void {
	sink = next ?? consoleSink;
}

export function createLogger(name: string): Logger {
	const write = (level: LogLevel, message: string, context?: LogContext): void => {
		if (SEVERITY[level] < SEVERITY[threshold]) return;
		// The reserved keys are spread LAST, so a context field can never overwrite them.
		sink({ ...context, level, logger: name, message, time: new Date().toISOString() });
	};
	return {
		debug: (message, context) => write("debug", message, context),
		info: (message, context) => write("info", message, context),
		warn: (message, context) => write("warn", message, context),
		error: (message, context) => write("error", message, context),
	};
}

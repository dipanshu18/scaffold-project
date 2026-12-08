import { afterEach, describe, expect, test } from "bun:test";
import { createLogger, type LogLine, setLogLevel, setLogSink } from "./logger";

function capture(): LogLine[] {
	const lines: LogLine[] = [];
	setLogSink((line) => lines.push(line));
	return lines;
}

afterEach(() => {
	setLogSink(undefined);
	setLogLevel("info");
});

describe("createLogger", () => {
	test("emits one structured line with the logger's name and the context", () => {
		const lines = capture();
		createLogger("billing").info("invoice sent", { invoiceId: "inv_1" });
		expect(lines).toHaveLength(1);
		expect(lines[0]).toMatchObject({ level: "info", logger: "billing", message: "invoice sent", invoiceId: "inv_1" });
	});

	test("drops lines below the threshold", () => {
		const lines = capture();
		const log = createLogger("billing");
		log.debug("noisy");
		setLogLevel("debug");
		log.debug("now visible");
		expect(lines.map((line) => line.message)).toEqual(["now visible"]);
	});

	test("a context field can never overwrite a reserved key", () => {
		const lines = capture();
		createLogger("billing").error("charge failed", { message: "card declined", level: "debug" });
		expect(lines[0]).toMatchObject({ level: "error", message: "charge failed" });
	});
});

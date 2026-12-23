import { describe, expect, test } from "bun:test";
import { classifyInbound, OPT_IN_KEYWORDS, OPT_OUT_KEYWORDS } from "./keywords.pure";

describe("classifyInbound", () => {
	test("every standard opt-out keyword opts out, in any case and with trailing punctuation", () => {
		for (const keyword of OPT_OUT_KEYWORDS) {
			expect(classifyInbound({ body: keyword })).toBe("opt-out");
			expect(classifyInbound({ body: ` ${keyword.toLowerCase()}! ` })).toBe("opt-out");
		}
	});

	test("opt-in and help keywords", () => {
		for (const keyword of OPT_IN_KEYWORDS) expect(classifyInbound({ body: keyword })).toBe("opt-in");
		expect(classifyInbound({ body: "help" })).toBe("help");
		expect(classifyInbound({ body: "Info." })).toBe("help");
	});

	test("a sentence is a message, even one that contains a keyword", () => {
		expect(classifyInbound({ body: "Can you stop by at 5?" })).toBe("message");
		expect(classifyInbound({ body: "STOP IT" })).toBe("message");
		expect(classifyInbound({ body: "" })).toBe("message");
	});

	test("the provider's own keyword class wins over the body", () => {
		expect(classifyInbound({ body: "arrêt", optOutType: "STOP" })).toBe("opt-out");
		expect(classifyInbound({ body: "stop", optOutType: "start" })).toBe("opt-in");
		expect(classifyInbound({ body: "stop", optOutType: "SOMETHING_NEW" })).toBe("opt-out");
	});
});

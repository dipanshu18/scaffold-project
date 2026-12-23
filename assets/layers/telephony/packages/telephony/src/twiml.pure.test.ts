import { describe, expect, test } from "bun:test";
import { emptyResponse, escapeXml, messageResponse, sayResponse } from "./twiml.pure";

const HEAD = '<?xml version="1.0" encoding="UTF-8"?>';

describe("twiml", () => {
	test("escapes every XML-significant character", () => {
		expect(escapeXml(`Tom & "Jerry" <b>'s`)).toBe("Tom &amp; &quot;Jerry&quot; &lt;b&gt;&apos;s");
	});

	test("text from a person cannot add verbs", () => {
		const twiml = sayResponse("Hi </Say><Dial>+19005550100</Dial><Say>");
		expect(twiml).not.toContain("<Dial>");
		expect(twiml).toBe(
			`${HEAD}<Response><Say>Hi &lt;/Say&gt;&lt;Dial&gt;+19005550100&lt;/Dial&gt;&lt;Say&gt;</Say><Hangup/></Response>`
		);
	});

	test("the empty, message and say documents", () => {
		expect(emptyResponse()).toBe(`${HEAD}<Response></Response>`);
		expect(messageResponse("Thanks!")).toBe(`${HEAD}<Response><Message>Thanks!</Message></Response>`);
		expect(sayResponse("Hold on", { hangup: false })).toBe(`${HEAD}<Response><Say>Hold on</Say></Response>`);
	});
});

import { describe, expect, test } from "bun:test";
import { parseList, publicWebhookUrl, statusCallbackUrl } from "@/modules/v1/telephony/services/telephony.pure";

describe("telephony helpers", () => {
	test("rebuilds the public url Twilio signed, keeping the query", () => {
		expect(publicWebhookUrl("https://api.example.com/", "http://10.0.0.7:3000/api/v1/telephony/twilio/sms?x=1")).toBe(
			"https://api.example.com/api/v1/telephony/twilio/sms?x=1"
		);
	});

	test("builds the status callback url from the same base", () => {
		expect(statusCallbackUrl(" https://api.example.com// ")).toBe(
			"https://api.example.com/api/v1/telephony/twilio/status"
		);
	});

	test("parses a comma-separated list", () => {
		expect(parseList(" +14155550100, ,+14155550101 ")).toEqual(["+14155550100", "+14155550101"]);
		expect(parseList(undefined)).toEqual([]);
	});
});

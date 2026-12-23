import { afterEach, describe, expect, test } from "bun:test";
import { type LogLine, setLogSink } from "@__SCOPE__/logger";
import { resetEnvCache } from "@/lib/env";
import { getMessenger, getOptOutStore, resetTelephonyRuntime } from "@/modules/v1/telephony/services/telephony.runtime";

const ENV_KEYS = ["DEPLOYMENT_ENVIRONMENT", "TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER"] as const;

function configure(values: Partial<Record<(typeof ENV_KEYS)[number], string>>): void {
	for (const key of ENV_KEYS) delete Bun.env[key];
	Object.assign(Bun.env, values);
	resetEnvCache();
	resetTelephonyRuntime();
}

afterEach(() => configure({}));

describe("telephony runtime", () => {
	test("locally, with no credentials, texts land in the log", async () => {
		configure({});
		const lines: LogLine[] = [];
		setLogSink((line) => lines.push(line));
		try {
			const sent = await getMessenger().sendSms({ to: "+14155552671", body: "Your code is 123456" });
			expect(sent).toMatchObject({ success: true, data: { status: "sent" } });
			expect(lines[0]).toMatchObject({ logger: "telephony", body: "[DEV] Your code is 123456" });
		} finally {
			setLogSink(undefined);
		}
	});

	test("Twilio credentials without a sending number fail loudly", () => {
		configure({ TWILIO_ACCOUNT_SID: "AC1", TWILIO_AUTH_TOKEN: "tok" });
		expect(() => getMessenger()).toThrow(/TWILIO_FROM_NUMBER/);
	});

	test("the memory opt-out store refuses a deploy", () => {
		configure({ DEPLOYMENT_ENVIRONMENT: "staging" });
		expect(() => getOptOutStore()).toThrow(/local-only/);
	});
});

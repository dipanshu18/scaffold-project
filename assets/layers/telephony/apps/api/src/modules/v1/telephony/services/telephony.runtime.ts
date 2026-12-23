import { createMessenger, type Messenger } from "@__SCOPE__/telephony/messenger";
import { createMemoryOptOutStore, type OptOutStore } from "@__SCOPE__/telephony/opt-outs";
import { createTransport } from "@__SCOPE__/telephony/transport";
import { getEnv } from "@/lib/env";
import { parseList, statusCallbackUrl } from "@/modules/v1/telephony/services/telephony.pure";

/**
 * The composition root for telephony in this app. Everything is built lazily, once per
 * process, so importing a module that sends a text opens nothing and reads no env.
 */
let optOuts: OptOutStore | undefined;
let messenger: Messenger | undefined;

/**
 * REPLACE the memory stand-in with a durable store (a table keyed by E.164, recording
 * when and how each change arrived). The stand-in refuses to run in a deploy, because
 * forgetting a STOP on restart means texting someone who opted out.
 */
export function getOptOutStore(): OptOutStore {
	optOuts ??= createMemoryOptOutStore({ environment: getEnv().DEPLOYMENT_ENVIRONMENT });
	return optOuts;
}

/**
 * The messenger app code sends through (`await getMessenger().sendSms({ to, body })`).
 * A misconfiguration THROWS here, at the edge, rather than downgrading to the console.
 */
export function getMessenger(): Messenger {
	if (messenger) return messenger;
	const env = getEnv();
	const transport = createTransport({
		environment: env.DEPLOYMENT_ENVIRONMENT,
		accountSid: env.TWILIO_ACCOUNT_SID,
		authToken: env.TWILIO_AUTH_TOKEN,
	});
	if (!transport.success) throw new Error(transport.error);
	if (transport.data.reachesPhones && !env.TWILIO_FROM_NUMBER) {
		throw new Error("TWILIO_FROM_NUMBER is required to send through Twilio");
	}
	const base = env.TELEPHONY_WEBHOOK_BASE_URL;
	messenger = createMessenger({
		transport: transport.data,
		// Twilio's magic test number; only an inert (console) transport ever sees it.
		from: env.TWILIO_FROM_NUMBER ?? "+15005550006",
		environment: env.DEPLOYMENT_ENVIRONMENT,
		optOuts: getOptOutStore(),
		testNumbers: parseList(env.TELEPHONY_TEST_NUMBERS),
		...(base ? { statusCallbackUrl: statusCallbackUrl(base) } : {}),
	});
	return messenger;
}

/** What webhook verification needs, or `null` when it cannot verify anything (then every webhook is refused). */
export function getWebhookConfig(): { authToken: string; baseUrl: string } | null {
	const env = getEnv();
	if (!env.TWILIO_AUTH_TOKEN || !env.TELEPHONY_WEBHOOK_BASE_URL) return null;
	return { authToken: env.TWILIO_AUTH_TOKEN, baseUrl: env.TELEPHONY_WEBHOOK_BASE_URL };
}

/** Tests only. */
export function resetTelephonyRuntime(): void {
	optOuts = undefined;
	messenger = undefined;
}

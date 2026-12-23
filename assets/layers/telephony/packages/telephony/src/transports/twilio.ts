import { z } from "zod";
import { type RefusalReason, TelephonyRefusal } from "../refusal";
import type { Accepted, CallRequest, SmsMessage, TelephonyTransport } from "../transport";

export type TwilioFetch = (request: Request) => Promise<Response>;

export type TwilioOptions = {
	accountSid: string;
	authToken: string;
	baseUrl?: string;
	timeoutMs?: number;
	/** Injected in tests; defaults to the global `fetch`. */
	fetch?: TwilioFetch;
};

const DEFAULT_BASE_URL = "https://api.twilio.com";
const DEFAULT_TIMEOUT_MS = 10_000;

/** Twilio error codes the messenger acts on. Everything else is `other`. */
const REFUSALS: Record<string, RefusalReason> = {
	"21610": "recipient-opted-out",
	"21211": "invalid-recipient",
	"21614": "invalid-recipient",
};

/** Twilio adds response fields over time, so these read what they need and ignore the rest. */
const createdSchema = z.object({ sid: z.string().min(1) });
const errorSchema = z.object({ code: z.number().optional(), message: z.string().optional() });

async function readJson(response: Response): Promise<unknown> {
	try {
		return await response.json();
	} catch {
		return undefined;
	}
}

function refusal(status: number, payload: unknown): Error {
	const parsed = errorSchema.safeParse(payload);
	const code = parsed.success && parsed.data.code !== undefined ? String(parsed.data.code) : undefined;
	const reason = (code && REFUSALS[code]) || "other";
	const message = parsed.success && parsed.data.message ? parsed.data.message : `HTTP ${status}`;
	return new TelephonyRefusal(`Twilio refused the request (${code ?? status}): ${message}`, reason, code);
}

/**
 * Twilio's REST API over `fetch` — no SDK, so nothing is imported or opened until the
 * first send, and a test hands in a fake `fetch`.
 *
 * Creates are NEVER retried here: a request that reached Twilio but lost its response
 * would text the person twice. The caller (usually a queue job) owns retry, and stores
 * the returned sid so a replay can tell it already sent.
 */
export function createTwilioTransport(options: TwilioOptions): TelephonyTransport {
	const baseUrl = options.baseUrl ?? DEFAULT_BASE_URL;
	const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
	const send: TwilioFetch = options.fetch ?? ((request) => fetch(request));
	const authorization = `Basic ${btoa(`${options.accountSid}:${options.authToken}`)}`;

	async function create(resource: "Messages" | "Calls", fields: Record<string, string | undefined>): Promise<Accepted> {
		const body = new URLSearchParams();
		for (const [key, value] of Object.entries(fields)) if (value !== undefined) body.set(key, value);
		const url = `${baseUrl}/2010-04-01/Accounts/${encodeURIComponent(options.accountSid)}/${resource}.json`;
		const response = await send(
			new Request(url, {
				method: "POST",
				headers: { authorization, "content-type": "application/x-www-form-urlencoded" },
				body,
				signal: AbortSignal.timeout(timeoutMs),
			})
		);
		const payload = await readJson(response);
		if (!response.ok) throw refusal(response.status, payload);
		const created = createdSchema.safeParse(payload);
		if (!created.success) throw new Error(`Twilio accepted the request but returned no sid (HTTP ${response.status})`);
		return { providerId: created.data.sid };
	}

	return {
		kind: "twilio",
		reachesPhones: true,
		sendSms: (message: SmsMessage) =>
			create("Messages", {
				To: message.to,
				From: message.from,
				Body: message.body,
				StatusCallback: message.statusCallbackUrl,
			}),
		startCall: (call: CallRequest) =>
			create("Calls", { To: call.to, From: call.from, Twiml: call.twiml, StatusCallback: call.statusCallbackUrl }),
	};
}

import { z } from "zod";

/**
 * The Twilio webhook payloads this package reads. Twilio adds fields over time, so these
 * are the one place a NON-strict object is right: the payload is signed, and refusing an
 * unknown key would drop real traffic. Each schema names only what the app reads.
 */
export const inboundSmsSchema = z.object({
	MessageSid: z.string().min(1),
	From: z.string().min(1),
	To: z.string().min(1),
	Body: z.string().default(""),
	/** Present when Twilio's Advanced Opt-Out matched a keyword: STOP / START / HELP. */
	OptOutType: z.string().optional(),
});
export type InboundSms = z.infer<typeof inboundSmsSchema>;

export const inboundCallSchema = z.object({
	CallSid: z.string().min(1),
	From: z.string().min(1),
	To: z.string().min(1),
});
export type InboundCall = z.infer<typeof inboundCallSchema>;

/** A plain string, not an enum: a status Twilio adds later must not turn into a 400. */
export const messageStatusSchema = z.object({
	MessageSid: z.string().min(1),
	MessageStatus: z.string().min(1),
	ErrorCode: z.string().optional(),
});
export type MessageStatusUpdate = z.infer<typeof messageStatusSchema>;

export type DeliveryOutcome = "pending" | "delivered" | "failed";

const OUTCOMES: Record<string, DeliveryOutcome> = {
	delivered: "delivered",
	read: "delivered",
	undelivered: "failed",
	failed: "failed",
	canceled: "failed",
};

/** What a status callback means for the message. Anything unrecognised is still pending. */
export function deliveryOutcome(status: string): DeliveryOutcome {
	return OUTCOMES[status.trim().toLowerCase()] ?? "pending";
}

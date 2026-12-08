import type { EmailMessage, EmailTransport } from "../transport";

/**
 * The slice of the Resend SDK this transport uses — structural, so a test hands in a
 * fake and never touches the network.
 */
export type ResendClient = {
	emails: {
		send(payload: {
			from: string;
			to: string[];
			subject: string;
			html: string;
			text: string;
			replyTo?: string;
		}): Promise<{ error: { message: string } | null }>;
	};
};

/**
 * Sends through Resend. The SDK is imported LAZILY on the first send, so importing
 * this package opens nothing and costs nothing until mail actually goes out.
 */
export function createResendTransport(options: { apiKey: string; client?: ResendClient }): EmailTransport {
	let client: ResendClient | undefined = options.client;
	const resolveClient = async (): Promise<ResendClient> => {
		if (client) return client;
		const { Resend } = await import("resend");
		client = new Resend(options.apiKey);
		return client;
	};
	return {
		kind: "resend",
		send: async (message: EmailMessage) => {
			const { error } = await (await resolveClient()).emails.send({
				from: message.from,
				to: [...message.to],
				subject: message.subject,
				html: message.html,
				text: message.text,
				replyTo: message.replyTo,
			});
			// Resend reports failures in the response, not as a rejection. A transport
			// throws, so the mailer can turn every failure into the same `Result`.
			if (error) throw new Error(`Resend refused the message: ${error.message}`);
		},
	};
}

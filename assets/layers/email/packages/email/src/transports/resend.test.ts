import { describe, expect, test } from "bun:test";
import { createResendTransport, type ResendClient } from "./resend";

const message = { from: "App <noreply@example.com>", to: ["a@example.com"], subject: "Hi", html: "<p>Hi</p>", text: "Hi" };

function fakeClient(error: { message: string } | null) {
	const calls: unknown[] = [];
	const client: ResendClient = {
		emails: {
			send: async (payload) => {
				calls.push(payload);
				return { error };
			},
		},
	};
	return { client, calls };
}

describe("resend transport", () => {
	test("hands the rendered message to the client", async () => {
		const fake = fakeClient(null);
		await createResendTransport({ apiKey: "re_test", client: fake.client }).send(message);
		expect(fake.calls).toEqual([
			{ from: message.from, to: ["a@example.com"], subject: "Hi", html: "<p>Hi</p>", text: "Hi", replyTo: undefined },
		]);
	});

	test("an error in the response becomes a rejection the mailer can catch", async () => {
		const fake = fakeClient({ message: "domain not verified" });
		const transport = createResendTransport({ apiKey: "re_test", client: fake.client });
		await expect(transport.send(message)).rejects.toThrow(/domain not verified/);
	});
});

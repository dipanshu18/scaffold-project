import { describe, expect, test } from "bun:test";
import { render } from "@react-email/components";
import { SignInCodeEmail } from "./sign-in-code";

describe("SignInCodeEmail", () => {
	const email = SignInCodeEmail({ productName: "Acme", code: "987654", expiresInMinutes: 10 });

	test("renders the code and its lifetime into the HTML", async () => {
		const html = await render(email);
		expect(html).toContain("987654");
		expect(html).toContain("Your sign-in code");
		expect(html).toMatch(/expires in (<!-- -->)?10(<!-- -->)? minutes/);
	});

	test("the plain-text part carries the code too — some clients show only that", async () => {
		const text = await render(email, { plainText: true });
		expect(text).toContain("987654");
		expect(text).toContain("expires in 10 minutes");
	});
});

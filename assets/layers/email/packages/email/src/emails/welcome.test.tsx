import { describe, expect, test } from "bun:test";
import { render } from "@react-email/components";
import { WelcomeEmail } from "./welcome";

describe("WelcomeEmail", () => {
	test("greets by name and links to the app", async () => {
		const html = await render(WelcomeEmail({ productName: "Acme", name: "Ada", appUrl: "https://app.example.com" }));
		expect(html).toContain("Ada");
		expect(html).toContain('href="https://app.example.com"');
	});
});

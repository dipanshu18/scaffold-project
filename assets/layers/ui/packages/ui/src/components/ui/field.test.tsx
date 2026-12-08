import { describe, expect, test } from "bun:test";
import type React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Field, FieldError, FieldLabel } from "./field";
import { Input } from "./input";
import { Textarea } from "./textarea";

function render(element: React.ReactElement): string {
	return renderToStaticMarkup(element);
}

describe("Field", () => {
	test("wires the label, description and error to the control", () => {
		const html = render(
			<Field description="We never share it." error="Enter a valid email." id="email" label="Email">
				<Input name="email" />
			</Field>
		);

		expect(html).toContain('id="email"');
		expect(html).toContain('for="email"');
		expect(html).toContain('aria-describedby="email-description email-error"');
		expect(html).toContain('aria-invalid="true"');
		expect(html).toContain('role="alert"');
		expect(html).toContain("Enter a valid email.");
	});

	test("a valid field is described by its description only", () => {
		const html = render(
			<Field description="Shown on your receipts." id="name" label="Name">
				<Input />
			</Field>
		);

		expect(html).toContain('aria-describedby="name-description"');
		expect(html).not.toContain('aria-invalid="');
		expect(html).not.toContain('role="alert"');
	});

	test("generates an id when the caller omits one", () => {
		const html = render(
			<Field label="Email">
				<Input />
			</Field>
		);
		const controlId = html.match(/<input[^>]*id="([^"]+)"/)?.[1];

		expect(controlId).toBeTruthy();
		expect(html).toContain(`for="${controlId}"`);
	});

	test("passes required and disabled through to the control", () => {
		const html = render(
			<Field disabled label="Email" required>
				<Textarea />
			</Field>
		);

		expect(html).toContain('aria-required="true"');
		expect(html).toContain("required");
		expect(html).toContain("disabled");
	});

	test("a textarea receives the same aria wiring", () => {
		const html = render(
			<Field error="Required" id="note" label="Note">
				<Textarea />
			</Field>
		);

		expect(html).toContain('aria-describedby="note-error"');
		expect(html).toContain('aria-invalid="true"');
	});

	test("accepts react-hook-form style error objects and ignores blank messages", () => {
		const html = render(
			<FieldError errors={["First problem", { message: "Second problem" }, "", null, { message: "  " }]} />
		);

		expect(html).toContain("First problem");
		expect(html).toContain("Second problem");
		expect(html).toContain('role="alert"');
	});

	test("renders nothing when there is no error", () => {
		expect(render(<FieldError errors={[undefined, null, ""]} />)).toBe("");
	});

	test("the parts compose on their own when the caller owns the ids", () => {
		const html = render(
			<Field>
				<FieldLabel htmlFor="custom">Label</FieldLabel>
				<Input id="custom" />
			</Field>
		);

		expect(html).toContain('for="custom"');
	});
});

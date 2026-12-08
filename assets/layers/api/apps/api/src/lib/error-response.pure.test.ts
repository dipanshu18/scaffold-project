import { describe, expect, test } from "bun:test";
import { ConflictError, InternalError } from "@/errors";
import { renderError } from "./error-response.pure";

describe("renderError", () => {
	test("a 4xx ApiError keeps its code, message and details, and logs nothing", () => {
		expect(renderError("UNKNOWN", new ConflictError("Title taken", { field: "title" }))).toEqual({
			status: 409,
			body: { error: "CONFLICT", message: "Title taken", field: "title" },
		});
	});

	test("details can never overwrite the code or the message", () => {
		const rendered = renderError("UNKNOWN", new ConflictError("Title taken", { error: "SPOOFED", message: "spoofed" }));
		expect(rendered.body).toEqual({ error: "CONFLICT", message: "Title taken" });
	});

	test("a 5xx ApiError is opaque to the client and its reason is logged", () => {
		const rendered = renderError("UNKNOWN", new InternalError("duplicate key value violates users_email_uidx"));
		expect(rendered.status).toBe(500);
		expect(rendered.body).toEqual({ error: "INTERNAL", message: "Internal server error" });
		expect(rendered.log?.context.cause).toContain("users_email_uidx");
	});

	test("a validation failure logs field paths but never values", () => {
		const error = { type: "body", all: [{ path: "/email", message: "Expected string", value: "secret@example.com" }] };
		const rendered = renderError("VALIDATION", error);
		expect(rendered.status).toBe(400);
		expect(rendered.log?.context).toEqual({ on: "body", issues: ["/email: Expected string"] });
		expect(JSON.stringify(rendered)).not.toContain("secret@example.com");
	});

	test("an unknown route is a 404", () => {
		expect(renderError("NOT_FOUND", new Error("NOT_FOUND"))).toEqual({
			status: 404,
			body: { error: "NOT_FOUND", message: "Not found" },
		});
	});

	test("anything else is an opaque 500 with the cause logged", () => {
		const rendered = renderError("UNKNOWN", new Error("connection reset"));
		expect(rendered.body).toEqual({ error: "INTERNAL", message: "Internal server error" });
		expect(rendered.log).toMatchObject({ level: "error", context: { cause: "connection reset" } });
	});
});

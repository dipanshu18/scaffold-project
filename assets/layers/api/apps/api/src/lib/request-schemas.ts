import type { OpenAPIV3 } from "openapi-types";
import { z } from "zod";

/**
 * Request bodies are validated with zod INSIDE the handler, not declared as an
 * Elysia `body:` schema. That keeps one error contract for bad input —
 * `400 { errors: [{ path, message }] }` with messages we wrote — and lets the same
 * zod schema be shared with a form on the client.
 *
 * `jsonBody` mirrors that schema into the route's OpenAPI `detail.requestBody`, so
 * the generated client still types the body. `io: "input"` emits the shape the
 * client sends (before defaults and transforms).
 */
export function jsonBody(schema: z.ZodType): OpenAPIV3.RequestBodyObject {
	// Bridges JSON-Schema dialects: structurally valid, differently typed.
	const jsonSchema = z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }) as OpenAPIV3.SchemaObject;
	return { required: true, content: { "application/json": { schema: jsonSchema } } };
}

/** The `errors` payload of a 400: one `{ path, message }` per failing field. */
export function formatZodError(error: z.ZodError): Array<{ path: string; message: string }> {
	return error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message }));
}
